import { orderFor, type OrderLine } from './order.js';
import type { SubscriptionSchedule } from './schedule.js';
import type { IsoDate } from './time.js';

export interface StopCustomer {
  id: string;
  riderId: string | null;
  routeOrder: number;
  /** Wallet balance minus stops already locked but not yet charged. */
  availablePaise: number;
  subscriptions: (SubscriptionSchedule & { productId: string })[];
  addOns: (OrderLine & { date: IsoDate })[];
}

export interface PlannedStop {
  customerId: string;
  riderId: string | null;
  routeOrder: number;
  items: { productId: string; quantity: number; unitPricePaise: number }[];
  totalPaise: number;
  /** The wallet cannot cover the order, so it is not sent out and nothing is charged. */
  lowBalance: boolean;
}

/**
 * The stops for `date`, made when that day's orders lock. Prices are frozen here.
 * The wallet must cover the whole order: the dairy does not procure milk nobody has paid for.
 */
export function planStops(date: IsoDate, customers: StopCustomer[], prices: Map<string, number>): PlannedStop[] {
  const stops: PlannedStop[] = [];
  for (const customer of customers) {
    const lines = orderFor(date, customer.subscriptions, customer.addOns);
    if (lines.length === 0) continue;

    const items = lines.map((line) => ({ ...line, unitPricePaise: prices.get(line.productId) ?? 0 }));
    const totalPaise = items.reduce((sum, item) => sum + item.quantity * item.unitPricePaise, 0);
    stops.push({
      customerId: customer.id,
      riderId: customer.riderId,
      routeOrder: customer.routeOrder,
      items,
      totalPaise,
      lowBalance: customer.availablePaise < totalPaise,
    });
  }
  return stops;
}
