import { fromDb } from '../dates.js';
import type { Prisma } from '../generated/prisma/client.js';

export const scheduleInclude = { quantities: true, pauses: true } satisfies Prisma.SubscriptionInclude;
type Row = Prisma.SubscriptionGetPayload<{ include: typeof scheduleInclude }>;

/** A database row in the shape the schedule rules understand. */
export function toSchedule(row: Row) {
  return {
    id: row.id,
    productId: row.productId,
    frequency: row.frequency,
    weekdays: row.weekdays,
    startDate: fromDb(row.startDate),
    endDate: row.endDate && fromDb(row.endDate),
    quantities: row.quantities.map((q) => ({ effectiveFrom: fromDb(q.effectiveFrom), quantity: q.quantity })),
    pauses: row.pauses.map((p) => ({ id: p.id, fromDate: fromDb(p.fromDate), toDate: fromDb(p.toDate) })),
  };
}
