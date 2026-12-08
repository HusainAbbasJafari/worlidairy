import { Router } from 'express';
import { z } from 'zod';
import { requireUser } from '../auth/middleware.js';
import { toDb } from '../dates.js';
import { db } from '../db.js';
import { applyRiderAction, ensureDeliveryDays, type ActionResult } from '../delivery/engine.js';
import { isLockedOut } from '../domain/lockout.js';
import { istInstant } from '../domain/riderAction.js';
import { istDate } from '../domain/time.js';
import { HttpError } from '../errors.js';
import { getSettings } from '../settings.js';
import { awardMilestones } from '../streak/rewards.js';

export const riderRoutes = Router();
const riderOnly = requireUser('RIDER');

// Today's stops in route order, and the load to pick up from the hub.
riderRoutes.get('/rider/route', riderOnly, async (_req, res) => {
  const now = new Date();
  await ensureDeliveryDays(now);
  const { lockoutTime } = await getSettings();
  const today = istDate(now);

  const stops = await db.delivery.findMany({
    // Low-balance orders were never sent out, so they are not on the route.
    where: { date: toDb(today), riderId: res.locals.user.id, OR: [{ reason: null }, { reason: { not: 'LOW_BALANCE' } }] },
    include: { items: { include: { product: true } }, customer: { include: { user: true } } },
    orderBy: { routeOrder: 'asc' },
  });

  const load = new Map<string, { productId: string; name: string; unit: string; imageUrl: string | null; photoUrl: string | null; quantity: number }>();
  for (const item of stops.flatMap((s) => s.items)) {
    const line = load.get(item.productId) ?? { productId: item.productId, name: item.product.name, unit: item.product.unit, imageUrl: item.product.imageUrl, photoUrl: item.product.photoUrl, quantity: 0 };
    line.quantity += item.quantity;
    load.set(item.productId, line);
  }

  res.json({
    date: today,
    serverTime: now.toISOString(),
    lockoutTime,
    lockoutAt: istInstant(today, lockoutTime).toISOString(),
    lockedOut: isLockedOut(today, now, lockoutTime),
    stops: stops.map((s) => ({
      id: s.id,
      routeOrder: s.routeOrder,
      status: s.status,
      reason: s.reason,
      markedAt: s.markedAt,
      customer: {
        name: s.customer.user.name,
        phone: s.customer.user.phone,
        address: s.customer.address,
        instructions: s.customer.instructions,
        latitude: s.customer.latitude,
        longitude: s.customer.longitude,
      },
      items: s.items.map((i) => ({ productId: i.productId, name: i.product.name, unit: i.product.unit, imageUrl: i.product.imageUrl, photoUrl: i.product.photoUrl, quantity: i.quantity })),
    })),
    load: [...load.values()],
  });
});

const action = z
  .object({
    clientActionId: z.string().min(8).max(64),
    deliveryId: z.string().min(1),
    type: z.enum(['DELIVERED', 'NOT_DELIVERED']),
    reason: z.enum(['CUSTOMER_UNAVAILABLE', 'GATE_LOCKED', 'ADDRESS_NOT_FOUND']).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    takenAt: z.iso.datetime(),
    ageMs: z.number().int().min(0).optional(),
  })
  .refine((a) => a.type === 'DELIVERED' || a.reason, 'Pick why it was not delivered.');

type Result = ActionResult & { retry?: boolean };

// Actions queued on the phone, in the order they were taken. Each one is answered separately:
// accepted, refused for good (drop it), or `retry` (keep it and send again later).
riderRoutes.post('/rider/actions', riderOnly, async (req, res) => {
  const { actions } = z.object({ actions: z.array(z.unknown()).min(1).max(100) }).parse(req.body);
  const receivedAt = new Date();
  await ensureDeliveryDays(receivedAt);

  const results: Result[] = [];
  const delivered: string[] = [];
  for (const raw of actions) {
    const parsed = action.safeParse(raw);
    const clientActionId = String((raw as { clientActionId?: unknown })?.clientActionId ?? '');
    if (!parsed.success) {
      results.push({ clientActionId, accepted: false, message: parsed.error.issues[0]?.message ?? 'Invalid action.' });
      continue;
    }
    try {
      const result = await applyRiderAction(res.locals.user.id, parsed.data, receivedAt);
      results.push(result);
      if (result.accepted && !result.duplicate && parsed.data.type === 'DELIVERED') delivered.push(parsed.data.deliveryId);
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      results.push({ clientActionId, accepted: false, retry: true, message: e instanceof HttpError ? e.message : 'Could not save yet. Will try again.' });
    }
  }
  res.json({ results, serverTime: new Date().toISOString() });

  // After answering, so the rider never waits for it. The customer's home screen catches up on anything missed here.
  // Nothing here may throw: the answer has already gone.
  if (delivered.length > 0) {
    try {
      const stops = await db.delivery.findMany({ where: { id: { in: delivered } }, select: { customerId: true } });
      for (const customerId of new Set(stops.map((s) => s.customerId))) {
        await awardMilestones(customerId).catch((e) => console.error('Streak reward failed', e));
      }
    } catch (e) {
      console.error('Streak reward failed', e);
    }
  }
});
