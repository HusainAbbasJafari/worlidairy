import { daysBetween, weekday, type IsoDate } from './time.js';

export interface SubscriptionSchedule {
  frequency: 'DAILY' | 'ALTERNATE' | 'WEEKDAYS';
  weekdays: number[];
  startDate: IsoDate;
  endDate?: IsoDate | null;
  quantities: { effectiveFrom: IsoDate; quantity: number }[];
  pauses: { fromDate: IsoDate; toDate: IsoDate }[];
}

export function isDeliveryDay(sub: SubscriptionSchedule, date: IsoDate): boolean {
  if (date < sub.startDate) return false;
  if (sub.endDate && date > sub.endDate) return false;
  if (sub.frequency === 'ALTERNATE') return daysBetween(sub.startDate, date) % 2 === 0;
  if (sub.frequency === 'WEEKDAYS') return sub.weekdays.includes(weekday(date));
  return true;
}

/** True when `date` is a delivery day the customer has skipped or paused. */
export function isPausedOn(sub: SubscriptionSchedule, date: IsoDate): boolean {
  return isDeliveryDay(sub, date) && sub.pauses.some((p) => date >= p.fromDate && date <= p.toDate);
}

/** Units to deliver on `date`; 0 if it is not a delivery day or the customer paused it. */
export function quantityOn(sub: SubscriptionSchedule, date: IsoDate): number {
  if (!isDeliveryDay(sub, date)) return 0;
  if (sub.pauses.some((p) => date >= p.fromDate && date <= p.toDate)) return 0;

  const latest = sub.quantities
    .filter((q) => q.effectiveFrom <= date)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
    .at(-1);
  return latest?.quantity ?? 0;
}
