import { orderFor, type OrderLine } from './order.js';
import { isPausedOn, type SubscriptionSchedule } from './schedule.js';
import type { IsoDate } from './time.js';

export type DayStatus =
  | 'DELIVERED'
  | 'NOT_DELIVERED'
  | 'PENDING' // today's stop, not marked yet
  | 'SKIPPED' // the customer skipped or paused it
  | 'SCHEDULED' // a future delivery
  | 'NONE'; // nothing due

export interface RecordedDelivery {
  status: 'PENDING' | 'DELIVERED' | 'NOT_DELIVERED';
  reason: string | null;
  items: OrderLine[];
}

/**
 * One day on the customer's calendar.
 * A recorded delivery (what the rider did) always wins. Otherwise the subscription plan decides.
 */
export function calendarDay(
  date: IsoDate,
  today: IsoDate,
  delivery: RecordedDelivery | undefined,
  subscriptions: (SubscriptionSchedule & { productId: string })[],
  addOns: (OrderLine & { date: IsoDate })[],
): { status: DayStatus; reason: string | null; items: OrderLine[] } {
  if (delivery) return { status: delivery.status, reason: delivery.reason, items: delivery.items };

  const skipped = subscriptions.some((sub) => isPausedOn(sub, date));
  const items = orderFor(date, subscriptions, addOns);

  // Past days without a recorded stop: nothing was sent out.
  if (date <= today) return { status: skipped ? 'SKIPPED' : 'NONE', reason: null, items: [] };
  if (items.length > 0) return { status: 'SCHEDULED', reason: null, items };
  return { status: skipped ? 'SKIPPED' : 'NONE', reason: null, items: [] };
}
