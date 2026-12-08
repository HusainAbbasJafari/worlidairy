import { scheduleInclude, toSchedule } from '../customer/subscriptions.js';
import { fromDb, toDb } from '../dates.js';
import { db } from '../db.js';
import { firstEditableDate } from '../domain/cutoff.js';
import { isLockedOut } from '../domain/lockout.js';
import { stopCharge } from '../domain/price.js';
import { actionTiming, nextStep } from '../domain/riderAction.js';
import { planStops } from '../domain/stops.js';
import { addDays, istDate, type IsoDate } from '../domain/time.js';
import { HttpError } from '../errors.js';
import { introProgress, introUseId } from '../offers/store.js';
import { getSettings } from '../settings.js';
import { isDuplicateKey, LONG_TRANSACTION } from '../transactions.js';

let lastRun = { key: '', at: 0 };
/** The run under way, if any: requests that arrive during it wait for it instead of starting their own. */
let running: { key: string; done: Promise<void> } | null = null;
/** For tests, and after the admin changes the times: run the next ensureDeliveryDays in full. */
export const forgetLastRun = () => (lastRun = { key: '', at: 0 });

/**
 * Brings the stored stops up to date with the server clock:
 * - every day whose orders have locked gets its stops (today, and tomorrow from the cutoff);
 * - from the lockout, every open stop of today or earlier becomes Not delivered (missed window), uncharged.
 * Requests that need stops call this first, so no scheduled job is needed. Safe to run often and in parallel.
 */
export async function ensureDeliveryDays(now = new Date()) {
  const { cutoffTime, lockoutTime } = await getSettings();
  const today = istDate(now);
  const lastLocked = addDays(firstEditableDate(now, cutoffTime), -1);
  const lockedOut = isLockedOut(today, now, lockoutTime);
  // Nothing new can lock until the day, the cutoff or the lockout moves on.
  const key = `${today}|${lastLocked}|${lockedOut}`;
  if (key === lastRun.key && now.getTime() - lastRun.at < 60_000) return;
  if (running?.key === key) return running.done;

  const done = (async () => {
    for (let day = today; day <= lastLocked; day = addDays(day, 1)) await lockOrders(day, today, now);
    await db.delivery.updateMany({
      where: { status: 'PENDING', date: lockedOut ? { lte: toDb(today) } : { lt: toDb(today) } },
      data: { status: 'NOT_DELIVERED', reason: 'MISSED_WINDOW', markedAt: now },
    });
    lastRun = { key, at: now.getTime() };
  })();
  running = { key, done };
  try {
    await done;
  } finally {
    if (running?.done === done) running = null;
  }
}

/** Creates the stops for a locked day, for every customer who has an order and no stop yet. */
async function lockOrders(date: IsoDate, today: IsoDate, now: Date) {
  const day = toDb(date);
  const existing = await db.delivery.findMany({ where: { date: day }, select: { customerId: true } });
  const stops = await planDay(date, today, existing.map((d) => d.customerId));
  if (stops.length === 0) return;

  // Fixed ids, so two requests doing this at once cannot create a stop, an item or an offer use twice.
  const stopId = (customerId: string) => `del-${customerId}-${date}`;
  const useId = (s: (typeof stops)[number]) => s.intro && introUseId(s.intro.offerId, s.customerId, s.intro.useNumber);
  await db.$transaction(async (tx) => {
    // The first intro-price day of a use records the use; later days find it already there.
    await tx.offerRedemption.createMany({
      skipDuplicates: true,
      data: stops.flatMap((s) =>
        s.intro
          ? [
              {
                id: useId(s)!,
                offerId: s.intro.offerId,
                customerId: s.customerId,
                useNumber: s.intro.useNumber,
                idempotencyKey: `intro:${s.intro.offerId}:${s.customerId}:${s.intro.useNumber}`,
              },
            ]
          : [],
      ),
    });
    await tx.delivery.createMany({
      skipDuplicates: true,
      data: stops.map((s) => ({
        id: stopId(s.customerId),
        customerId: s.customerId,
        date: day,
        riderId: s.riderId,
        routeOrder: s.routeOrder,
        discountPaise: s.discountPaise,
        redemptionId: useId(s),
        ...(s.lowBalance && { status: 'NOT_DELIVERED' as const, reason: 'LOW_BALANCE' as const, markedAt: now }),
      })),
    });
    const made = new Set(
      (await tx.delivery.findMany({ where: { id: { in: stops.map((s) => stopId(s.customerId)) } }, select: { id: true } })).map((d) => d.id),
    );
    await tx.deliveryItem.createMany({
      skipDuplicates: true,
      data: stops
        .filter((s) => made.has(stopId(s.customerId)))
        .flatMap((s) => s.items.map((item) => ({ id: `${stopId(s.customerId)}-${item.productId}`, deliveryId: stopId(s.customerId), ...item }))),
    });
  }, LONG_TRANSACTION);
}

/**
 * The stops `date` would get if its orders locked now, for every customer with an order except `skip`.
 * Locking uses this, and so does the demand sheet before the cutoff, so the two always agree.
 */
export async function planDay(date: IsoDate, today: IsoDate, skip: string[] = []) {
  const day = toDb(date);
  const [customers, products, unpaid, intro] = await Promise.all([
    db.customer.findMany({
      where: { userId: { notIn: skip } },
      include: {
        subscriptions: { where: { startDate: { lte: day }, OR: [{ endDate: null }, { endDate: { gte: day } }] }, include: scheduleInclude },
        addOns: { where: { date: day } },
      },
    }),
    db.product.findMany({ select: { id: true, pricePaise: true } }),
    // Stops locked for earlier days but not charged yet: the wallet has to cover those too.
    db.delivery.findMany({ where: { status: 'PENDING', date: { gte: toDb(today), lt: day } }, include: { items: true } }),
    introProgress(),
  ]);

  const owed = new Map<string, number>();
  for (const d of unpaid) {
    owed.set(d.customerId, (owed.get(d.customerId) ?? 0) + stopCharge(d));
  }
  return planStops(
    date,
    customers.map((c) => ({
      id: c.userId,
      riderId: c.riderId,
      routeOrder: c.routeOrder,
      availablePaise: c.walletBalancePaise - (owed.get(c.userId) ?? 0),
      subscriptions: c.subscriptions.map(toSchedule),
      addOns: c.addOns.map((a) => ({ productId: a.productId, quantity: a.quantity, date })),
      introOffers: intro(c.userId),
    })),
    new Map(products.map((p) => [p.id, p.pricePaise])),
  );
}

export interface RiderActionInput {
  /** Made by the phone when the rider taps, and kept until synced: the same action always has the same id. */
  clientActionId: string;
  deliveryId: string;
  type: 'DELIVERED' | 'NOT_DELIVERED';
  reason?: 'CUSTOMER_UNAVAILABLE' | 'GATE_LOCKED' | 'ADDRESS_NOT_FOUND';
  latitude?: number;
  longitude?: number;
  /** The phone's clock when tapped. Stored for the record only, never used to decide. */
  takenAt: string;
  /** Milliseconds between the tap and sending, measured by a clock the rider cannot change. */
  ageMs?: number;
}

export interface ActionResult {
  clientActionId: string;
  accepted: boolean;
  message: string;
  /** True when this action was seen before: nothing was done again. */
  duplicate?: boolean;
}

/**
 * Applies one Delivered / Not delivered action, once. Sending the same action again returns the first answer.
 * The stop change, the wallet charge and the record of the action are one transaction.
 */
export async function applyRiderAction(riderId: string, action: RiderActionInput, receivedAt = new Date()): Promise<ActionResult> {
  const replay = (seen: { accepted: boolean; message: string }) => ({
    clientActionId: action.clientActionId,
    accepted: seen.accepted,
    message: seen.message,
    duplicate: true,
  });
  const seen = await db.riderAction.findUnique({ where: { clientActionId: action.clientActionId } });
  if (seen) return replay(seen);

  const { lockoutTime } = await getSettings();
  try {
    return await db.$transaction(async (tx) => {
      const delivery = await tx.delivery.findUnique({
        where: { id: action.deliveryId },
        include: { items: true, redemption: { include: { offer: true } } },
      });
      let accepted = false;
      let message = 'This stop is not on your route.';

      if (delivery && delivery.riderId === riderId) {
        const date = fromDb(delivery.date);
        const timing = actionTiming({ deliveryDate: date, lockoutTime, receivedAt, ageMs: action.ageMs });
        const step = nextStep(delivery, action.type);
        if (!timing.ok) message = timing.message;
        else if (!step.ok) message = step.message;
        else {
          accepted = true;
          message = step.message;
          if (step.change) {
            // Changes the stop only if nobody changed it since it was read.
            const { count } = await tx.delivery.updateMany({
              where: { id: delivery.id, status: delivery.status, reason: delivery.reason },
              data: {
                status: action.type,
                reason: action.type === 'NOT_DELIVERED' ? action.reason : null,
                markedAt: timing.at,
                proofLatitude: action.latitude ?? null,
                proofLongitude: action.longitude ?? null,
              },
            });
            if (count === 0) throw new HttpError(409, 'This stop just changed. Trying again.');
          }
          if (step.charge) {
            const amount = stopCharge(delivery);
            const saving = delivery.discountPaise ?? 0;
            const customer = await tx.customer.update({
              where: { userId: delivery.customerId },
              data: { walletBalancePaise: { decrement: amount } },
            });
            // The unique key makes a second charge for the same stop impossible, even if everything above failed.
            await tx.walletTransaction.create({
              data: {
                customerId: delivery.customerId,
                type: 'DELIVERY',
                amountPaise: -amount,
                balanceAfterPaise: customer.walletBalancePaise,
                note: delivery.redemption && saving > 0 ? `Delivery on ${date} · ${delivery.redemption.offer.name}` : `Delivery on ${date}`,
                savingPaise: saving,
                idempotencyKey: `delivery:${delivery.id}`,
              },
            });
            // The offer's total discount grows only when a discounted stop is actually charged.
            if (delivery.redemptionId && saving > 0) {
              await tx.offerRedemption.update({ where: { id: delivery.redemptionId }, data: { discountPaise: { increment: saving } } });
            }
          }
        }
      }

      await tx.riderAction.create({
        data: { clientActionId: action.clientActionId, riderId, deliveryId: action.deliveryId, deviceTime: new Date(action.takenAt), accepted, message },
      });
      return { clientActionId: action.clientActionId, accepted, message };
    }, LONG_TRANSACTION);
  } catch (e) {
    // The same action may have arrived twice at the same moment, and this copy lost the race
    // (duplicate key, or the stop changed under it): answer as the first copy did.
    const first = await db.riderAction.findUnique({ where: { clientActionId: action.clientActionId } });
    if (first) return replay(first);
    if (isDuplicateKey(e)) throw new HttpError(409, 'This stop just changed. Trying again.');
    throw e;
  }
}
