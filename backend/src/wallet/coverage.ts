import { scheduleInclude, toSchedule } from '../customer/subscriptions.js';
import { fromDb, toDb } from '../dates.js';
import { db } from '../db.js';
import { firstEditableDate } from '../domain/cutoff.js';
import { orderFor } from '../domain/order.js';
import { addDays, istDate } from '../domain/time.js';
import { walletCoverage, type DayCost } from '../domain/wallet.js';
import { getSettings } from '../settings.js';

/** How far ahead to look when working out how long the balance lasts. */
const HORIZON_DAYS = 30;

/**
 * How many coming delivery days the customer's balance pays for.
 * Stops that already locked count at their frozen price; later days at today's prices.
 */
export async function customerCoverage(customerId: string, balancePaise: number, now = new Date()) {
  const { cutoffTime } = await getSettings();
  const today = istDate(now);
  const from = firstEditableDate(now, cutoffTime);
  const until = addDays(from, HORIZON_DAYS - 1);

  const [locked, subscriptions, addOns, products] = await Promise.all([
    // Locked and not charged yet. Low-balance stops are not here: they were never sent out.
    db.delivery.findMany({ where: { customerId, status: 'PENDING', date: { gte: toDb(today) } }, include: { items: true } }),
    db.subscription.findMany({
      where: { customerId, OR: [{ endDate: null }, { endDate: { gte: toDb(from) } }] },
      include: scheduleInclude,
    }),
    db.addOn.findMany({ where: { customerId, date: { gte: toDb(from), lte: toDb(until) } } }),
    db.product.findMany({ select: { id: true, pricePaise: true } }),
  ]);

  const price = new Map(products.map((p) => [p.id, p.pricePaise]));
  const schedules = subscriptions.map(toSchedule);
  const extras = addOns.map((a) => ({ productId: a.productId, quantity: a.quantity, date: fromDb(a.date) }));

  const days: DayCost[] = locked.map((stop) => ({
    date: fromDb(stop.date),
    costPaise: stop.items.reduce((sum, i) => sum + i.quantity * i.unitPricePaise, 0),
  }));
  for (let date = from; date <= until; date = addDays(date, 1)) {
    const costPaise = orderFor(date, schedules, extras).reduce((sum, l) => sum + l.quantity * (price.get(l.productId) ?? 0), 0);
    days.push({ date, costPaise });
  }
  return walletCoverage(balancePaise, days);
}
