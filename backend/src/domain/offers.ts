import type { PricedItem } from './price.js';
import type { IsoDate } from './time.js';

export interface OfferRule {
  id: string;
  name: string;
  type: 'RECHARGE_BONUS' | 'INTRO_PRICE';
  /** RECHARGE_BONUS: the bonus. INTRO_PRICE: the price of one unit. */
  valuePaise: number;
  minRechargePaise: number | null;
  productId: string | null;
  days: number | null;
  newCustomersOnly: boolean;
  startDate: IsoDate;
  endDate: IsoDate;
  /** Uses allowed per customer. */
  usageLimit: number;
  active: boolean;
}

/** What the server knows about one customer, to decide whether they may start an offer. */
export interface Eligibility {
  /** Uses of this offer the customer has made so far. */
  uses: number;
  /** The customer has had at least one order delivered. */
  hasDelivered: boolean;
}

export const isRunning = (offer: OfferRule, date: IsoDate) => offer.active && offer.startDate <= date && date <= offer.endDate;

/** True when the customer may start a new use of the offer on `date`. */
export function canStart(offer: OfferRule, date: IsoDate, who: Eligibility): boolean {
  return isRunning(offer, date) && who.uses < offer.usageLimit && !(offer.newCustomersOnly && who.hasDelivered);
}

export interface RechargeBonus {
  offer: OfferRule;
  bonusPaise: number;
}

/** The bonus for recharging `amountPaise` on `date`: the biggest one this customer can still use, or null. */
export function rechargeBonus(
  offers: OfferRule[],
  amountPaise: number,
  date: IsoDate,
  who: (offerId: string) => Eligibility,
): RechargeBonus | null {
  let best: RechargeBonus | null = null;
  for (const offer of offers) {
    if (offer.type !== 'RECHARGE_BONUS' || amountPaise < (offer.minRechargePaise ?? 0)) continue;
    if (!canStart(offer, date, who(offer.id))) continue;
    if (!best || offer.valuePaise > best.bonusPaise) best = { offer, bonusPaise: offer.valuePaise };
  }
  return best;
}

/** What one day at the intro price takes off an order: one unit of the offer's product, down to the offer price. */
export function introDiscount(offer: OfferRule, items: (PricedItem & { productId: string })[]): number {
  const line = items.find((i) => i.productId === offer.productId && i.quantity > 0);
  return line ? Math.max(0, line.unitPricePaise - offer.valuePaise) : 0;
}

export interface IntroProgress extends Eligibility {
  offer: OfferRule;
  /** Days of the latest use already at the intro price and not failed. */
  daysUsed: number;
}

export interface IntroPlan {
  offerId: string;
  /** Which use this day belongs to: the latest one if it still has days left, else a new one. */
  useNumber: number;
  discountPaise: number;
}

/**
 * The intro price for one customer's order on `date`, or null.
 * A use already started keeps going until its days run out, unless the offer is switched off.
 * A day without the offer's product does not use up a day.
 */
export function planIntro(date: IsoDate, items: (PricedItem & { productId: string })[], offers: IntroProgress[]): IntroPlan | null {
  let best: IntroPlan | null = null;
  for (const p of offers) {
    if (p.offer.type !== 'INTRO_PRICE') continue;
    const discountPaise = introDiscount(p.offer, items);
    if (discountPaise <= 0) continue;

    const continuing = p.offer.active && p.uses > 0 && p.daysUsed < (p.offer.days ?? 0);
    // A use already under way always wins, so a customer is never moved to a new use mid-way.
    if (continuing) return { offerId: p.offer.id, useNumber: p.uses, discountPaise };
    if (canStart(p.offer, date, p) && (!best || discountPaise > best.discountPaise)) {
      best = { offerId: p.offer.id, useNumber: p.uses + 1, discountPaise };
    }
  }
  return best;
}
