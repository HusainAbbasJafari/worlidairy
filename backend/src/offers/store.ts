import { fromDb } from '../dates.js';
import { db } from '../db.js';
import { canStart, type Eligibility, type IntroProgress, type OfferRule } from '../domain/offers.js';
import type { IsoDate } from '../domain/time.js';
import type { Offer } from '../generated/prisma/client.js';

/** A database row in the shape the offer rules understand. */
export const toRule = (row: Offer): OfferRule => ({
  id: row.id,
  name: row.name,
  type: row.type,
  valuePaise: row.valuePaise,
  minRechargePaise: row.minRechargePaise,
  productId: row.productId,
  days: row.days,
  newCustomersOnly: row.newCustomersOnly,
  startDate: fromDb(row.startDate),
  endDate: fromDb(row.endDate),
  usageLimit: row.usageLimit,
  active: row.active,
});

export async function loadOffers(type?: OfferRule['type']): Promise<OfferRule[]> {
  const rows = await db.offer.findMany({ where: type && { type }, orderBy: { createdAt: 'asc' } });
  return rows.map(toRule);
}

/** Uses of each offer by one customer, and whether they have had a delivery: what eligibility depends on. */
export async function eligibilityOf(customerId: string): Promise<(offerId: string) => Eligibility> {
  const [uses, delivered] = await Promise.all([
    db.offerRedemption.groupBy({ by: ['offerId'], where: { customerId }, _count: { _all: true } }),
    db.delivery.findFirst({ where: { customerId, status: 'DELIVERED' }, select: { id: true } }),
  ]);
  const count = new Map(uses.map((u) => [u.offerId, u._count._all]));
  return (offerId) => ({ uses: count.get(offerId) ?? 0, hasDelivered: Boolean(delivered) });
}

/** Intro-price uses get fixed ids, so two requests locking the same day cannot record a use twice. */
export const introUseId = (offerId: string, customerId: string, useNumber: number) => `use-${offerId}-${customerId}-${useNumber}`;

/** For each customer, the intro-price offers and how far they are through each: what locking needs to price a stop. */
export async function introProgress(customerId?: string): Promise<(customerId: string) => IntroProgress[]> {
  const offers = await loadOffers('INTRO_PRICE');
  if (offers.length === 0) return () => [];
  const [uses, delivered] = await Promise.all([
    db.offerRedemption.findMany({
      where: { offerId: { in: offers.map((o) => o.id) }, customerId },
      select: {
        offerId: true,
        customerId: true,
        useNumber: true,
        // Days at the intro price that were not failed: a failed day is not charged, so it does not use up a day.
        _count: { select: { deliveries: { where: { status: { not: 'NOT_DELIVERED' } } } } },
      },
    }),
    db.delivery.findMany({ where: { status: 'DELIVERED', customerId }, distinct: ['customerId'], select: { customerId: true } }),
  ]);
  const hasDelivered = new Set(delivered.map((d) => d.customerId));

  return (customerId) =>
    offers.map((offer) => {
      const mine = uses.filter((u) => u.offerId === offer.id && u.customerId === customerId);
      const latest = mine.reduce<(typeof mine)[number] | null>((a, u) => (!a || u.useNumber > a.useNumber ? u : a), null);
      return { offer, uses: mine.length, hasDelivered: hasDelivered.has(customerId), daysUsed: latest?._count.deliveries ?? 0 };
    });
}

/**
 * The offers one customer can use, to show before they pay: running ones they can still start,
 * and an intro price they are part-way through. Read-only: nothing is claimed here.
 * An intro price on a product that is switched off is not offered: it cannot be subscribed to.
 */
export async function offersFor(customerId: string, date: IsoDate) {
  const [offers, who, intro, active] = await Promise.all([
    loadOffers(),
    eligibilityOf(customerId),
    introProgress(customerId),
    db.product.findMany({ where: { active: true }, select: { id: true } }),
  ]);
  const progress = intro(customerId);
  const onSale = new Set(active.map((p) => p.id));
  return offers.flatMap((offer) => {
    if (offer.type === 'INTRO_PRICE' && !onSale.has(offer.productId ?? '')) return [];
    const uses = who(offer.id).uses;
    const p = progress.find((x) => x.offer.id === offer.id);
    const daysLeft = p && p.uses > 0 && offer.active ? Math.max(0, (offer.days ?? 0) - p.daysUsed) : 0;
    if (!canStart(offer, date, who(offer.id)) && daysLeft === 0) return [];
    return [
      {
        id: offer.id,
        name: offer.name,
        type: offer.type,
        valuePaise: offer.valuePaise,
        minRechargePaise: offer.minRechargePaise,
        productId: offer.productId,
        days: offer.days,
        endDate: offer.endDate,
        usesLeft: offer.usageLimit - uses,
        /** Intro price only: days left of the use under way; 0 when none is under way. */
        daysLeft,
      },
    ];
  });
}
