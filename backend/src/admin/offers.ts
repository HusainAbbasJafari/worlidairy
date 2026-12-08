import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { toDb } from '../dates.js';
import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { toRule } from '../offers/store.js';

export const offerRoutes = Router();
const adminOnly = requireUser('ADMIN');

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid date.').refine((v) => !Number.isNaN(Date.parse(v)), 'Pick a valid date.');

const fields = {
  name: z.string().trim().min(3, 'Give the offer a name customers will understand.').max(80),
  type: z.enum(['RECHARGE_BONUS', 'INTRO_PRICE'], 'Pick the kind of offer.'),
  valuePaise: z.number().int().min(0).max(5000_00, 'The value looks too high.'),
  minRechargePaise: z.number().int().min(100_00, 'The minimum recharge must be at least ₹100.').max(20_000_00).nullable(),
  productId: z.string().min(1).nullable(),
  days: z.number().int().min(1, 'At least 1 day.').max(60, 'At most 60 days.').nullable(),
  newCustomersOnly: z.boolean(),
  startDate: date,
  endDate: date,
  usageLimit: z.number().int().min(1, 'Allow at least 1 use.').max(100),
  active: z.boolean(),
};

/** A whole offer, with the checks that depend on its type. Edits are merged into the stored offer and checked the same way. */
const offer = z
  .object(fields)
  .superRefine((o, ctx) => {
    const fail = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (o.endDate < o.startDate) fail('endDate', 'The end date is before the start date.');
    if (o.type === 'RECHARGE_BONUS') {
      if (o.minRechargePaise === null) fail('minRechargePaise', 'Set the smallest recharge that gets the bonus.');
      else if (o.valuePaise > o.minRechargePaise) fail('valuePaise', 'The bonus cannot be more than the recharge.');
      if (o.valuePaise < 100) fail('valuePaise', 'The bonus must be at least ₹1.');
    } else {
      if (o.productId === null) fail('productId', 'Pick the product sold at the intro price.');
      if (o.days === null) fail('days', 'Set how many delivery days the intro price lasts.');
    }
  })
  // Fields of the other type are cleared, so an offer never carries rules that do not apply to it.
  .transform((o) =>
    o.type === 'RECHARGE_BONUS' ? { ...o, productId: null, days: null } : { ...o, minRechargePaise: null },
  );

const newOffer = z.object({
  ...fields,
  minRechargePaise: fields.minRechargePaise.default(null),
  productId: fields.productId.default(null),
  days: fields.days.default(null),
  newCustomersOnly: fields.newCustomersOnly.default(false),
  usageLimit: fields.usageLimit.default(1),
  active: fields.active.default(true),
});
const offerChange = z.object(fields).partial();

async function assertProduct(productId: string | null) {
  if (productId && !(await db.product.findUnique({ where: { id: productId } }))) throw new HttpError(400, 'That product does not exist.');
}

const toData = (o: z.infer<typeof offer>) => ({ ...o, startDate: toDb(o.startDate), endDate: toDb(o.endDate) });

// Every offer, with how many customers used it and the total discount given.
// A recharge bonus counts when credited; an intro price counts each day a discounted stop is charged.
offerRoutes.get('/admin/offers', adminOnly, async (_req, res) => {
  const [offers, uses, customers] = await Promise.all([
    db.offer.findMany({ include: { product: true }, orderBy: [{ active: 'desc' }, { createdAt: 'desc' }] }),
    db.offerRedemption.groupBy({ by: ['offerId'], _count: { _all: true }, _sum: { discountPaise: true } }),
    db.offerRedemption.groupBy({ by: ['offerId', 'customerId'] }),
  ]);
  res.json({
    offers: offers.map((o) => {
      const used = uses.find((u) => u.offerId === o.id);
      return {
        ...toRule(o),
        product: o.product && { id: o.product.id, name: o.product.name, unit: o.product.unit, pricePaise: o.product.pricePaise },
        uses: used?._count._all ?? 0,
        customersUsed: customers.filter((c) => c.offerId === o.id).length,
        totalDiscountPaise: used?._sum.discountPaise ?? 0,
      };
    }),
  });
});

offerRoutes.post('/admin/offers', adminOnly, async (req, res) => {
  const body = offer.parse(newOffer.parse(req.body));
  await assertProduct(body.productId);
  const created = await db.offer.create({ data: toData(body) });
  res.status(201).json({ offer: toRule(created) });
});

// Edit, reschedule or switch off. Uses already made stay as they were; a lower usage limit only stops new uses.
// The type cannot change once the offer has been used, so its history keeps meaning what it meant.
offerRoutes.put('/admin/offers/:id', adminOnly, async (req, res) => {
  const change = offerChange.parse(req.body);
  const id = String(req.params.id);
  const stored = await db.offer.findUnique({ where: { id } });
  if (!stored) throw new HttpError(404, 'Offer not found.');

  const current = toRule(stored);
  if (change.type && change.type !== current.type && (await db.offerRedemption.count({ where: { offerId: id } })) > 0) {
    throw new HttpError(409, 'This offer has been used, so its type cannot change. Create a new offer instead.');
  }
  const { id: _id, ...rest } = current;
  const body = offer.parse({ ...rest, ...change });
  await assertProduct(body.productId);
  const updated = await db.offer.update({ where: { id }, data: toData(body) });
  res.json({ offer: toRule(updated) });
});
