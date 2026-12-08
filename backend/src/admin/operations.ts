import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { toDb } from '../dates.js';
import { db } from '../db.js';
import { ensureDeliveryDays, forgetLastRun, planDay } from '../delivery/engine.js';
import { isLocked } from '../domain/cutoff.js';
import { demandSheet, type DemandLine, type DemandStop } from '../domain/demand.js';
import { isLockedOut } from '../domain/lockout.js';
import { istInstant } from '../domain/riderAction.js';
import { deliveredRate, routeStatus } from '../domain/routeStatus.js';
import { stopCharge } from '../domain/price.js';
import { checkTimes } from '../domain/settings.js';
import { addDays, istDate } from '../domain/time.js';
import { HttpError } from '../errors.js';
import { getSettings } from '../settings.js';

export const operationsRoutes = Router();
const adminOnly = requireUser('ADMIN');

// Today's delivery status for each route, as riders work. The app polls this.
operationsRoutes.get('/admin/today', adminOnly, async (_req, res) => {
  const now = new Date();
  await ensureDeliveryDays(now);
  const { lockoutTime } = await getSettings();
  const today = istDate(now);

  const [stops, riders] = await Promise.all([
    db.delivery.findMany({
      where: { date: toDb(today) },
      select: {
        riderId: true,
        status: true,
        reason: true,
        markedAt: true,
        discountPaise: true,
        items: { select: { quantity: true, unitPricePaise: true } },
      },
    }),
    db.user.findMany({ where: { role: 'RIDER' }, orderBy: { name: 'asc' } }),
  ]);
  const { routes, total } = routeStatus(stops.map((s) => ({ ...s, totalPaise: stopCharge(s) })));
  const lastMarked = (riderId: string | null) =>
    stops
      .filter((s) => s.riderId === riderId && s.markedAt && s.reason !== 'LOW_BALANCE' && s.reason !== 'MISSED_WINDOW')
      .map((s) => s.markedAt!.toISOString())
      .sort()
      .at(-1) ?? null;

  const unassigned = routes.get('');
  res.json({
    date: today,
    serverTime: now.toISOString(),
    lockoutTime,
    lockoutAt: istInstant(today, lockoutTime).toISOString(),
    lockedOut: isLockedOut(today, now, lockoutTime),
    total: { ...total, deliveredRate: deliveredRate(total) },
    routes: [
      ...riders.map((r) => {
        const counts = routes.get(r.id) ?? routeStatus([]).total;
        return { riderId: r.id, name: r.name, phone: r.phone, ...counts, deliveredRate: deliveredRate(counts), lastMarkedAt: lastMarked(r.id) };
      }),
      // Stops of customers who have no rider yet: they reach nobody until the admin assigns one.
      ...(unassigned ? [{ riderId: null, name: 'No rider', phone: null, ...unassigned, deliveredRate: deliveredRate(unassigned), lastMarkedAt: null }] : []),
    ],
  });
});

// Tomorrow's procurement and packing sheet. Before the cutoff it is worked out live from subscriptions,
// skips and add-ons with the same planner that locks orders; from the cutoff it is read from the locked stops.
operationsRoutes.get('/admin/demand', adminOnly, async (_req, res) => {
  const now = new Date();
  await ensureDeliveryDays(now);
  const { cutoffTime } = await getSettings();
  const today = istDate(now);
  const date = addDays(today, 1);
  const locked = isLocked(date, now, cutoffTime);

  let stops: DemandStop[];
  if (locked) {
    const rows = await db.delivery.findMany({ where: { date: toDb(date) }, include: { items: true } });
    stops = rows.map((d) => ({ customerId: d.customerId, items: d.items, lowBalance: d.reason === 'LOW_BALANCE' }));
  } else {
    stops = await planDay(date, today);
  }
  const sheet = demandSheet(stops);
  const products = await db.product.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] });
  const withProduct = (lines: DemandLine[]) =>
    products
      .map((p) => ({ line: lines.find((l) => l.productId === p.id), product: p }))
      .filter((x) => x.line)
      .map(({ line, product }) => ({ ...line!, name: product.name, unit: product.unit, imageUrl: product.imageUrl, photoUrl: product.photoUrl }));

  res.json({
    date,
    locked,
    cutoffTime,
    // Until it locks, customers can still change it.
    ...sheet,
    lines: withProduct(sheet.lines),
    heldBack: withProduct(sheet.heldBack),
  });
});

operationsRoutes.get('/admin/settings', adminOnly, async (_req, res) => {
  const { cutoffTime, lockoutTime } = await getSettings();
  res.json({ cutoffTime, lockoutTime });
});

operationsRoutes.put('/admin/settings', adminOnly, async (req, res) => {
  const body = z.object({ cutoffTime: z.string(), lockoutTime: z.string() }).parse(req.body);
  const problem = checkTimes(body.cutoffTime, body.lockoutTime);
  if (problem) throw new HttpError(400, problem);
  const saved = await db.settings.upsert({ where: { id: 1 }, update: body, create: { id: 1, ...body } });
  // The new times decide what is locked from now on.
  forgetLastRun();
  res.json({ cutoffTime: saved.cutoffTime, lockoutTime: saved.lockoutTime });
});

// Rider actions the server refused (for example marked after the lockout), for the admin to look into.
operationsRoutes.get('/admin/rider-actions', adminOnly, async (_req, res) => {
  const since = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
  const actions = await db.riderAction.findMany({ where: { accepted: false, receivedAt: { gte: since } }, orderBy: { receivedAt: 'desc' }, take: 100 });
  const [riders, stops] = await Promise.all([
    db.user.findMany({ where: { id: { in: [...new Set(actions.map((a) => a.riderId))] } } }),
    db.delivery.findMany({ where: { id: { in: [...new Set(actions.map((a) => a.deliveryId))] } }, include: { customer: { include: { user: true } } } }),
  ]);
  res.json({
    actions: actions.map((a) => {
      const stop = stops.find((s) => s.id === a.deliveryId);
      return {
        id: a.clientActionId,
        rider: riders.find((r) => r.id === a.riderId)?.name ?? 'Unknown rider',
        customer: stop?.customer.user.name ?? 'Unknown stop',
        date: stop ? stop.date.toISOString().slice(0, 10) : null,
        stopStatus: stop?.status ?? null,
        stopReason: stop?.reason ?? null,
        deviceTime: a.deviceTime,
        receivedAt: a.receivedAt,
        message: a.message,
      };
    }),
  });
});
