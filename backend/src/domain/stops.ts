import { orderFor, type OrderLine } from './order.js';
import { planIntro, type IntroPlan, type IntroProgress } from './offers.js';
import { itemsTotal } from './price.js';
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
  /** Intro-price offers and how far this customer is through each. */
  introOffers?: IntroProgress[];
}

export interface PlannedStop {
  customerId: string;
  riderId: string | null;
  routeOrder: number;
  items: { productId: string; quantity: number; unitPricePaise: number }[];
  /** The intro price applied to this stop, if any. */
  intro: IntroPlan | null;
  discountPaise: number;
  /** What the customer pays: the items less the discount. */
  totalPaise: number;
  /** The wallet cannot cover the order, so it is not sent out and nothing is charged. */
  lowBalance: boolean;
}

/**
 * The stops for `date`, made when that day's orders lock. Prices are frozen here.
 * The wallet must cover the whole order: the dairy does not procure milk nobody has paid for.
 * An intro price is taken off here, so the price the customer pays is frozen with the order.
 * A stop held back for low balance gets no intro price: it does not use up an offer day.
 */
export function planStops(date: IsoDate, customers: StopCustomer[], prices: Map<string, number>): PlannedStop[] {
  const stops: PlannedStop[] = [];
  for (const customer of customers) {
    const lines = orderFor(date, customer.subscriptions, customer.addOns);
    if (lines.length === 0) continue;

    const items = lines.map((line) => ({ ...line, unitPricePaise: prices.get(line.productId) ?? 0 }));
    const intro = planIntro(date, items, customer.introOffers ?? []);
    const discountPaise = intro?.discountPaise ?? 0;
    const totalPaise = itemsTotal(items) - discountPaise;
    const lowBalance = customer.availablePaise < totalPaise;
    stops.push({
      customerId: customer.id,
      riderId: customer.riderId,
      routeOrder: customer.routeOrder,
      items,
      intro: lowBalance ? null : intro,
      discountPaise: lowBalance ? 0 : discountPaise,
      totalPaise: lowBalance ? itemsTotal(items) : totalPaise,
      lowBalance,
    });
  }
  return stops;
}
