import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { fromDb, toDb } from '../dates.js';
import { db } from '../db.js';
import { ensureDeliveryDays } from '../delivery/engine.js';
import { formatAddress, isIndianPincode } from '../domain/address.js';
import { calendarDay } from '../domain/calendar.js';
import { firstEditableDate } from '../domain/cutoff.js';
import { orderFor } from '../domain/order.js';
import { ratingSummary } from '../domain/rating.js';
import { quantityOn } from '../domain/schedule.js';
import { addDays, istDate, type IsoDate } from '../domain/time.js';
import { isLowBalance, walletCoverage } from '../domain/wallet.js';
import { HttpError } from '../errors.js';
import { getSettings } from '../settings.js';
import { offersFor } from '../offers/store.js';
import { streakSummary } from '../streak/rewards.js';
import { comingDayCosts } from '../wallet/coverage.js';
import { month as monthParam } from './month.js';
import { scheduleInclude, toSchedule } from './subscriptions.js';

const date = z.string().refine((v) => {
  const time = Date.parse(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(time) && new Date(time).toISOString().startsWith(v);
}, 'Pick a valid date.');
const quantity = z.number().int().min(1, 'Quantity must be at least 1.').max(20, 'At most 20 per day.');

/** The server's clock decides what can still change. The app's clock is never used. */
async function editableFrom() {
  const { cutoffTime } = await getSettings();
  return { cutoffTime, from: firstEditableDate(new Date(), cutoffTime) };
}

/** Refuses a day that is already locked, instead of silently changing a different day. */
async function assertEditable(day: IsoDate) {
  const { cutoffTime, from } = await editableFrom();
  if (day < from) {
    throw new HttpError(409, `Orders for ${day} are locked (cutoff ${cutoffTime} IST). The first day you can change is ${from}.`);
  }
}

async function ownSubscription(id: string, customerId: string) {
  const sub = await db.subscription.findFirst({ where: { id, customerId }, include: scheduleInclude });
  if (!sub) throw new HttpError(404, 'Subscription not found.');
  return sub;
}

async function activeProduct(id: string) {
  const product = await db.product.findFirst({ where: { id, active: true } });
  if (!product) throw new HttpError(404, 'This product is not available.');
  return product;
}

/** A rider needs somewhere to go and someone to call: address and phone come before the first order. */
async function assertHasAddress(customerId: string) {
  const customer = await db.customer.findUnique({ where: { userId: customerId }, include: { user: true } });
  if (!customer?.address) throw new HttpError(400, 'Add your delivery address first.');
  if (!customer.user.phone) throw new HttpError(400, 'Add your mobile number first, so the rider can reach you.');
}

export const customerRoutes = Router();
const customerOnly = requireUser('CUSTOMER');

customerRoutes.get('/products', requireUser(), async (_req, res) => {
  const [products, totals] = await Promise.all([
    db.product.findMany({ where: { active: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    db.productRating.groupBy({ by: ['productId'], _sum: { stars: true }, _count: { _all: true } }),
  ]);
  res.json({
    products: products.map((product) => {
      const total = totals.find((t) => t.productId === product.id);
      return { ...product, rating: ratingSummary(total?._sum.stars ?? 0, total?._count._all ?? 0) };
    }),
  });
});

customerRoutes.get('/customer/home', customerOnly, async (_req, res) => {
  const { id, name } = res.locals.user;
  await ensureDeliveryDays();
  const tomorrow = addDays(istDate(new Date()), 1);
  // Pays any milestone reward due before the balance is read, so the balance includes it.
  const [streak, { cutoffTime, from }] = await Promise.all([streakSummary(id), editableFrom()]);

  const [customer, subscriptions, addOns, products, favourites, ratings, delivered, tomorrowStop, offers, dayCosts] = await Promise.all([
    db.customer.findUniqueOrThrow({ where: { userId: id } }),
    db.subscription.findMany({ where: { customerId: id }, include: scheduleInclude, orderBy: { createdAt: 'asc' } }),
    db.addOn.findMany({ where: { customerId: id, date: { gte: toDb(tomorrow) } }, orderBy: { date: 'asc' } }),
    db.product.findMany(),
    db.favourite.findMany({ where: { customerId: id }, orderBy: { createdAt: 'asc' } }),
    db.productRating.findMany({ where: { customerId: id } }),
    db.deliveryItem.findMany({
      where: { delivery: { customerId: id, status: 'DELIVERED' } },
      distinct: ['productId'],
      select: { productId: true },
    }),
    db.delivery.findUnique({ where: { customerId_date: { customerId: id, date: toDb(tomorrow) } } }),
    offersFor(id, istDate(new Date())),
    comingDayCosts(id),
  ]);

  const coverage = walletCoverage(customer.walletBalancePaise, dayCosts);
  const product = (productId: string) => products.find((p) => p.id === productId)!;
  const schedules = subscriptions.map(toSchedule).filter((s) => !s.endDate || s.endDate >= from);
  const extras = addOns.map((a) => ({ productId: a.productId, quantity: a.quantity, date: fromDb(a.date) }));
  const lines = (day: IsoDate) =>
    orderFor(day, schedules, extras).map((line) => ({ ...line, product: product(line.productId) }));

  res.json({
    profile: {
      name,
      address: customer.address,
      instructions: customer.instructions,
      // The parts, to edit. Customers from before parts existed have only the one line, in `address`.
      addressParts: {
        label: customer.addressLabel,
        flat: customer.flat,
        building: customer.building,
        area: customer.area,
        landmark: customer.landmark,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
      },
      pinned: customer.latitude !== null && customer.longitude !== null,
    },
    walletBalancePaise: customer.walletBalancePaise,
    // Worked out on the server from the stops: delivered days in a row, the next milestone, and badges.
    streak,
    // How many coming delivery days the balance pays for; `low` when fewer than 2.
    walletCoverage: { ...coverage, low: isLowBalance(coverage) },
    cutoffTime,
    tomorrow,
    firstEditableDate: from,
    tomorrowOrder: lines(tomorrow),
    // Set once tomorrow's order has locked, e.g. NOT_DELIVERED / LOW_BALANCE when the wallet could not cover it.
    tomorrowStop: tomorrowStop && { status: tomorrowStop.status, reason: tomorrowStop.reason, discountPaise: tomorrowStop.discountPaise },
    offers,
    editableOrder: lines(from),
    subscriptions: schedules.map((s) => {
      // The quantity that applies to the next day the customer can still change.
      const current = s.quantities
        .filter((q) => q.effectiveFrom <= (from > s.startDate ? from : s.startDate))
        .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
        .at(-1);
      return {
        id: s.id,
        product: product(s.productId),
        frequency: s.frequency,
        weekdays: s.weekdays,
        startDate: s.startDate,
        quantity: current?.quantity ?? 0,
        // Units due on the first day the customer can still change; 0 if skipped or not a delivery day.
        quantityOnFirstEditable: quantityOn(s, from),
        pauses: s.pauses.filter((p) => p.toDate >= tomorrow).sort((a, b) => a.fromDate.localeCompare(b.fromDate)),
      };
    }),
    addOns: extras.map((a) => ({ ...a, product: product(a.productId) })),
    favouriteIds: favourites.map((f) => f.productId),
    myRatings: ratings.map((r) => ({ productId: r.productId, stars: r.stars })),
    // Products delivered to this customer at least once: only these can be rated.
    ratableProductIds: delivered.map((d) => d.productId),
  });
});

// The heart button. Saving twice is harmless.
customerRoutes.put('/customer/favourites/:productId', customerOnly, async (req, res) => {
  const key = { customerId: res.locals.user.id, productId: String(req.params.productId) };
  await activeProduct(key.productId);
  await db.favourite.upsert({ where: { customerId_productId: key }, update: {}, create: key });
  res.json({ favourite: true });
});

customerRoutes.delete('/customer/favourites/:productId', customerOnly, async (req, res) => {
  await db.favourite.deleteMany({ where: { customerId: res.locals.user.id, productId: String(req.params.productId) } });
  res.json({ favourite: false });
});

// 1 to 5 stars, once the product has been delivered to this customer. Rating again replaces the old stars.
customerRoutes.put('/customer/ratings/:productId', customerOnly, async (req, res) => {
  const { stars } = z.object({ stars: z.number().int().min(1, 'Pick 1 to 5 stars.').max(5, 'Pick 1 to 5 stars.') }).parse(req.body);
  const key = { customerId: res.locals.user.id, productId: String(req.params.productId) };

  const delivered = await db.deliveryItem.findFirst({
    where: { productId: key.productId, delivery: { customerId: key.customerId, status: 'DELIVERED' } },
    select: { id: true },
  });
  if (!delivered) throw new HttpError(403, 'You can rate a product once it has been delivered to you.');

  await db.productRating.upsert({ where: { customerId_productId: key }, update: { stars }, create: { ...key, stars } });
  res.json({ stars });
});

const addressBody = z.object({
  label: z.enum(['Home', 'Work', 'Other']).default('Home'),
  flat: z.string().trim().min(1, 'Enter your flat or house number.').max(40),
  building: z.string().trim().min(2, 'Enter your building or society.').max(80),
  area: z.string().trim().min(3, 'Enter your street and area.').max(100),
  landmark: z.string().trim().max(60).default(''),
  city: z.string().trim().min(2, 'Enter your city.').max(50),
  state: z.string().trim().min(2, 'Enter your state.').max(50),
  pincode: z.string().trim().refine(isIndianPincode, 'Enter your 6-digit pincode.'),
  // From the phone's location, when the customer pins it. Leaving them out keeps the pin there is.
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});

// Name, address and delivery instructions. Each part is saved only if sent, so each screen saves its own.
customerRoutes.put('/customer/profile', customerOnly, async (req, res) => {
  const body = z
    .object({
      name: z.string().trim().min(1, 'Enter your name.').max(60).optional(),
      address: addressBody.optional(),
      instructions: z.string().trim().max(200).optional(),
    })
    .parse(req.body);
  const { id } = res.locals.user;
  const a = body.address;
  await db.user.update({
    where: { id },
    data: {
      name: body.name,
      customer: {
        update: {
          instructions: body.instructions,
          ...(a && {
            address: formatAddress(a),
            addressLabel: a.label,
            flat: a.flat,
            building: a.building,
            area: a.area,
            landmark: a.landmark,
            city: a.city,
            state: a.state,
            pincode: a.pincode,
            ...(a.latitude !== undefined && { latitude: a.latitude, longitude: a.longitude ?? null }),
          }),
        },
      },
    },
  });
  res.json({ ok: true });
});

customerRoutes.post('/customer/subscriptions', customerOnly, async (req, res) => {
  const body = z
    .object({
      productId: z.string(),
      quantity,
      frequency: z.enum(['DAILY', 'ALTERNATE', 'WEEKDAYS']),
      weekdays: z.array(z.number().int().min(0).max(6)).default([]),
      startDate: date,
    })
    .refine((b) => b.frequency !== 'WEEKDAYS' || b.weekdays.length > 0, 'Choose at least one weekday.')
    .parse(req.body);
  const customerId = res.locals.user.id;

  await assertEditable(body.startDate);
  await assertHasAddress(customerId);
  await activeProduct(body.productId);

  const existing = await db.subscription.findFirst({
    where: { customerId, productId: body.productId, OR: [{ endDate: null }, { endDate: { gte: toDb(body.startDate) } }] },
  });
  if (existing) throw new HttpError(409, 'You already subscribe to this. Change its quantity instead.');

  await db.subscription.create({
    data: {
      customerId,
      productId: body.productId,
      frequency: body.frequency,
      weekdays: body.frequency === 'WEEKDAYS' ? [...new Set(body.weekdays)].sort() : [],
      startDate: toDb(body.startDate),
      quantities: { create: { effectiveFrom: toDb(body.startDate), quantity: body.quantity } },
    },
  });
  res.status(201).json({ appliedFrom: body.startDate });
});

customerRoutes.post('/customer/subscriptions/:id/quantity', customerOnly, async (req, res) => {
  const body = z.object({ quantity }).parse(req.body);
  const sub = await ownSubscription(String(req.params.id), res.locals.user.id);

  // Takes effect from the first unlocked day, or from the start date if that is later.
  const { from } = await editableFrom();
  const start = fromDb(sub.startDate);
  const effectiveFrom = toDb(from > start ? from : start);

  await db.quantityChange.upsert({
    where: { subscriptionId_effectiveFrom: { subscriptionId: sub.id, effectiveFrom } },
    update: { quantity: body.quantity },
    create: { subscriptionId: sub.id, effectiveFrom, quantity: body.quantity },
  });
  res.json({ appliedFrom: fromDb(effectiveFrom) });
});

// "Skip tomorrow" is a pause with the same from and to date.
customerRoutes.post('/customer/subscriptions/:id/pauses', customerOnly, async (req, res) => {
  const body = z
    .object({ fromDate: date, toDate: date })
    .refine((b) => b.toDate >= b.fromDate, 'The end date is before the start date.')
    .parse(req.body);
  const sub = await ownSubscription(String(req.params.id), res.locals.user.id);
  await assertEditable(body.fromDate);

  await db.pause.create({
    data: { subscriptionId: sub.id, fromDate: toDb(body.fromDate), toDate: toDb(body.toDate) },
  });
  res.status(201).json({ appliedFrom: body.fromDate });
});

// Resume: days already locked stay paused, the rest are delivered again.
customerRoutes.delete('/customer/pauses/:id', customerOnly, async (req, res) => {
  const pause = await db.pause.findFirst({
    where: { id: String(req.params.id), subscription: { customerId: res.locals.user.id } },
  });
  if (!pause) throw new HttpError(404, 'Pause not found.');

  const { from } = await editableFrom();
  if (fromDb(pause.toDate) < from) throw new HttpError(409, 'Those days are already locked.');

  if (fromDb(pause.fromDate) >= from) await db.pause.delete({ where: { id: pause.id } });
  else await db.pause.update({ where: { id: pause.id }, data: { toDate: toDb(addDays(from, -1)) } });
  res.json({ appliedFrom: from });
});

customerRoutes.delete('/customer/subscriptions/:id', customerOnly, async (req, res) => {
  const sub = await ownSubscription(String(req.params.id), res.locals.user.id);
  const { from } = await editableFrom();
  await db.subscription.update({ where: { id: sub.id }, data: { endDate: toDb(addDays(from, -1)) } });
  res.json({ appliedFrom: from });
});

// One-time extra for the next unlocked day. Quantity 0 removes it.
customerRoutes.put('/customer/addons', customerOnly, async (req, res) => {
  const body = z.object({ productId: z.string(), date, quantity: z.number().int().min(0).max(20) }).parse(req.body);
  const customerId = res.locals.user.id;

  await assertEditable(body.date);
  const { from } = await editableFrom();
  if (body.date !== from) throw new HttpError(400, `Add-ons can only be booked for ${from}.`);

  const key = { customerId, productId: body.productId, date: toDb(body.date) };
  if (body.quantity === 0) {
    await db.addOn.deleteMany({ where: key });
  } else {
    await assertHasAddress(customerId);
    await activeProduct(body.productId);
    await db.addOn.upsert({
      where: { customerId_productId_date: key },
      update: { quantity: body.quantity },
      create: { ...key, quantity: body.quantity },
    });
  }
  res.json({ appliedFrom: body.date });
});

// Every day of one month: delivered, not delivered, skipped, or planned.
customerRoutes.get('/customer/calendar', customerOnly, async (req, res) => {
  const today = istDate(new Date());
  const month = monthParam(today.slice(0, 7)).parse(req.query.month);
  const first = `${month}-01`;
  const days: IsoDate[] = [];
  for (let d = first; d.startsWith(month); d = addDays(d, 1)) days.push(d);
  const last = days.at(-1)!;
  const customerId = res.locals.user.id;
  await ensureDeliveryDays();

  const [deliveries, subscriptions, addOns, products] = await Promise.all([
    db.delivery.findMany({
      where: { customerId, date: { gte: toDb(first), lte: toDb(last) } },
      include: { items: true },
    }),
    db.subscription.findMany({ where: { customerId }, include: scheduleInclude }),
    db.addOn.findMany({ where: { customerId, date: { gte: toDb(first), lte: toDb(last) } } }),
    db.product.findMany(),
  ]);

  const schedules = subscriptions.map(toSchedule);
  const extras = addOns.map((a) => ({ productId: a.productId, quantity: a.quantity, date: fromDb(a.date) }));
  const recorded = new Map(
    deliveries.map((d) => [
      fromDb(d.date),
      { status: d.status, reason: d.reason, items: d.items.map((i) => ({ productId: i.productId, quantity: i.quantity })) },
    ]),
  );
  const product = (id: string) => products.find((p) => p.id === id)!;

  res.json({
    month,
    today,
    days: days.map((date) => {
      const day = calendarDay(date, today, recorded.get(date), schedules, extras);
      return { date, ...day, items: day.items.map((i) => ({ ...i, product: product(i.productId) })) };
    }),
  });
});
