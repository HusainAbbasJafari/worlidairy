import { quantityOn, type SubscriptionSchedule } from './schedule.js';
import type { IsoDate } from './time.js';

export interface OrderLine {
  productId: string;
  quantity: number;
}

/**
 * What one customer should receive on `date`: subscriptions plus one-time add-ons.
 * The customer app, rider route and demand sheet must all use this, so they always agree.
 */
export function orderFor(
  date: IsoDate,
  subscriptions: (SubscriptionSchedule & { productId: string })[],
  addOns: (OrderLine & { date: IsoDate })[],
): OrderLine[] {
  const totals = new Map<string, number>();
  const add = (productId: string, quantity: number) => {
    if (quantity > 0) totals.set(productId, (totals.get(productId) ?? 0) + quantity);
  };
  for (const sub of subscriptions) add(sub.productId, quantityOn(sub, date));
  for (const addOn of addOns) if (addOn.date === date) add(addOn.productId, addOn.quantity);

  return [...totals].map(([productId, quantity]) => ({ productId, quantity }));
}
