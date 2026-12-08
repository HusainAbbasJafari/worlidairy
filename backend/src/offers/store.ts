import { fromDb } from '../dates.js';
import { db } from '../db.js';
import type { Eligibility, OfferRule } from '../domain/offers.js';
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
