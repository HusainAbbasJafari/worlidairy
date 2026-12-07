import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { normalizePhone } from '../auth/phone.js';
import { scheduleInclude, toSchedule } from '../customer/subscriptions.js';
import { toDb } from '../dates.js';
import { db } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { firstEditableDate } from '../domain/cutoff.js';
import { quantityOn } from '../domain/schedule.js';
import { istDate } from '../domain/time.js';
import { HttpError } from '../errors.js';
import { getSettings } from '../settings.js';
import { LONG_TRANSACTION } from '../transactions.js';
import { adjustWallet } from '../wallet/adjust.js';

export const peopleRoutes = Router();
const adminOnly = requireUser('ADMIN');

/** What the admin sees of a customer, with subscriptions as they stand on `from`, the next day that can still change. */
const customerInclude = (from: string) =>
  ({
    user: true,
    rider: true,
    subscriptions: { where: { OR: [{ endDate: null }, { endDate: { gte: toDb(from) } }] }, include: { ...scheduleInclude, product: true } },
  }) satisfies Prisma.CustomerInclude;
type CustomerRow = Prisma.CustomerGetPayload<{ include: ReturnType<typeof customerInclude> }>;

function describeCustomer(c: CustomerRow, from: string) {
  return {
    id: c.userId,
    name: c.user.name,
    phone: c.user.phone,
    email: c.user.email,
    address: c.address,
    instructions: c.instructions,
    walletBalancePaise: c.walletBalancePaise,
    rider: c.rider && { id: c.rider.id, name: c.rider.name },
    routeOrder: c.routeOrder,
    subscriptions: c.subscriptions.map((row) => {
      const s = toSchedule(row);
      const start = s.startDate > from ? s.startDate : from;
      const current = s.quantities.filter((q) => q.effectiveFrom <= start).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom)).at(-1);
      return {
        id: s.id,
        product: { id: row.product.id, name: row.product.name, unit: row.product.unit, pricePaise: row.product.pricePaise },
        frequency: s.frequency,
        weekdays: s.weekdays,
        startDate: s.startDate,
        quantity: current?.quantity ?? 0,
        // Paused (vacation or skip) on the next day that can still change.
        pausedOnNext: s.pauses.some((p) => p.fromDate <= from && from <= p.toDate),
        quantityOnNext: quantityOn(s, from),
      };
    }),
  };
}

async function nextEditableDate() {
  const { cutoffTime } = await getSettings();
  return firstEditableDate(new Date(), cutoffTime);
}

// Every customer with their subscriptions, wallet balance and rider. `q` filters by name, phone, email or address.
peopleRoutes.get('/admin/customers', adminOnly, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const from = await nextEditableDate();
  const customers = await db.customer.findMany({
    where: q
      ? { OR: [{ user: { name: { contains: q, mode: 'insensitive' } } }, { user: { phone: { contains: q } } }, { user: { email: { contains: q, mode: 'insensitive' } } }, { address: { contains: q, mode: 'insensitive' } }] }
      : {},
    include: customerInclude(from),
    orderBy: { user: { name: 'asc' } },
  });
  res.json({ nextEditableDate: from, customers: customers.map((c) => describeCustomer(c, from)) });
});

peopleRoutes.get('/admin/customers/:id', adminOnly, async (req, res) => {
  const from = await nextEditableDate();
  const customer = await db.customer.findUnique({ where: { userId: String(req.params.id) }, include: customerInclude(from) });
  if (!customer) throw new HttpError(404, 'Customer not found.');
  res.json({ nextEditableDate: from, customer: describeCustomer(customer, from) });
});

// The last wallet lines of one customer, for the adjustment screen.
peopleRoutes.get('/admin/customers/:id/transactions', adminOnly, async (req, res) => {
  const transactions = await db.walletTransaction.findMany({
    where: { customerId: String(req.params.id) },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
  res.json({ transactions });
});

// Manual credit or debit. The reason is required and shows on the customer's statement.
peopleRoutes.post('/admin/customers/:id/wallet', adminOnly, async (req, res) => {
  const body = z
    .object({
      amountPaise: z
        .number()
        .int('Enter whole paise.')
        .refine((v) => v !== 0, 'Enter an amount.')
        .refine((v) => Math.abs(v) <= 50_000_00, 'At most ₹50,000 at a time.'),
      reason: z.string().trim().min(5, 'Write a reason the customer will understand.').max(120),
      requestId: z.string().min(8).max(64),
    })
    .parse(req.body);
  const result = await adjustWallet({ customerId: String(req.params.id), adminName: res.locals.user.name, ...body });
  res.json(result);
});

async function assertRider(riderId: string) {
  const rider = await db.user.findUnique({ where: { id: riderId } });
  if (rider?.role !== 'RIDER') throw new HttpError(404, 'Rider not found.');
}

// Puts a customer on a rider's route, at the end. Stops already locked but not delivered move with them,
// so a new customer's next delivery reaches a rider straight away.
peopleRoutes.put('/admin/customers/:id/rider', adminOnly, async (req, res) => {
  const { riderId } = z.object({ riderId: z.string().nullable() }).parse(req.body);
  const customerId = String(req.params.id);
  const customer = await db.customer.findUnique({ where: { userId: customerId } });
  if (!customer) throw new HttpError(404, 'Customer not found.');
  if (riderId) await assertRider(riderId);
  if (customer.riderId === riderId) return res.json({ riderId, routeOrder: customer.routeOrder });

  const today = istDate(new Date());
  const routeOrder = await db.$transaction(async (tx) => {
    const last = riderId ? await tx.customer.aggregate({ where: { riderId }, _max: { routeOrder: true } }) : null;
    const order = riderId ? (last!._max.routeOrder ?? 0) + 1 : 0;
    await tx.customer.update({ where: { userId: customerId }, data: { riderId, routeOrder: order } });
    await tx.delivery.updateMany({
      where: { customerId, status: 'PENDING', date: { gte: toDb(today) } },
      data: { riderId, routeOrder: order },
    });
    return order;
  }, LONG_TRANSACTION);
  res.json({ riderId, routeOrder });
});

// Riders, each with the customers on their route in order, and the customers who have no rider yet.
peopleRoutes.get('/admin/riders', adminOnly, async (_req, res) => {
  const [riders, unassigned] = await Promise.all([
    db.user.findMany({
      where: { role: 'RIDER' },
      include: { route: { include: { user: true }, orderBy: { routeOrder: 'asc' } } },
      orderBy: { name: 'asc' },
    }),
    db.customer.findMany({ where: { riderId: null }, include: { user: true }, orderBy: { user: { createdAt: 'desc' } } }),
  ]);
  const stop = (c: (typeof unassigned)[number]) => ({ id: c.userId, name: c.user.name, phone: c.user.phone, email: c.user.email, address: c.address });
  res.json({
    riders: riders.map((r) => ({ id: r.id, name: r.name, phone: r.phone, customers: r.route.map(stop) })),
    unassigned: unassigned.map(stop),
  });
});

// A new rider signs in with this phone number and the usual code.
peopleRoutes.post('/admin/riders', adminOnly, async (req, res) => {
  const body = z
    .object({
      name: z.string().trim().min(2, 'Enter the rider’s name.').max(60),
      phone: z.string().transform((v, ctx) => normalizePhone(v) ?? (ctx.addIssue({ code: 'custom', message: 'Enter a 10-digit mobile number.' }), z.NEVER)),
    })
    .parse(req.body);
  const existing = await db.user.findUnique({ where: { phone: body.phone } });
  if (existing) throw new HttpError(409, `This number already belongs to ${existing.role === 'CUSTOMER' ? 'a customer' : `${existing.name}`}.`);
  const rider = await db.user.create({ data: { name: body.name, phone: body.phone, role: 'RIDER' } });
  res.status(201).json({ rider: { id: rider.id, name: rider.name, phone: rider.phone, customers: [] } });
});

// The order the rider visits their customers in. Locked stops not yet delivered follow the new order.
peopleRoutes.put('/admin/riders/:id/order', adminOnly, async (req, res) => {
  const { customerIds } = z.object({ customerIds: z.array(z.string()).max(500) }).parse(req.body);
  const riderId = String(req.params.id);
  await assertRider(riderId);
  const onRoute = await db.customer.findMany({ where: { riderId }, select: { userId: true } });
  const same = onRoute.length === customerIds.length && onRoute.every((c) => customerIds.includes(c.userId));
  if (!same) throw new HttpError(409, 'The route changed while you were editing. Refresh and try again.');

  const today = istDate(new Date());
  await db.$transaction(async (tx) => {
    for (const [i, customerId] of customerIds.entries()) {
      await tx.customer.update({ where: { userId: customerId }, data: { routeOrder: i + 1 } });
      await tx.delivery.updateMany({ where: { customerId, riderId, status: 'PENDING', date: { gte: toDb(today) } }, data: { routeOrder: i + 1 } });
    }
  }, LONG_TRANSACTION);
  res.json({ ok: true });
});
