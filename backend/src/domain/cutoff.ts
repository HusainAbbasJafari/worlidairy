import { addDays, istDate, istTime, type IsoDate } from './time.js';

/**
 * The first delivery day a customer can still change.
 * Before the cutoff that is tomorrow; from the cutoff onwards it is the day after tomorrow.
 */
export function firstEditableDate(now: Date, cutoffTime: string): IsoDate {
  const daysAhead = istTime(now) < cutoffTime ? 1 : 2;
  return addDays(istDate(now), daysAhead);
}

export function isLocked(deliveryDate: IsoDate, now: Date, cutoffTime: string): boolean {
  return deliveryDate < firstEditableDate(now, cutoffTime);
}
