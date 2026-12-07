import { istDate, istTime, type IsoDate } from './time.js';

/**
 * True once a day's stops can no longer be marked Delivered.
 * `now` must be the server's clock, never a time sent by the phone.
 */
export function isLockedOut(deliveryDate: IsoDate, now: Date, lockoutTime: string): boolean {
  const today = istDate(now);
  if (deliveryDate !== today) return deliveryDate < today;
  return istTime(now) >= lockoutTime;
}

/** Stops can only be marked on their own day, before the lockout. */
export function canMarkDelivered(deliveryDate: IsoDate, now: Date, lockoutTime: string): boolean {
  return deliveryDate === istDate(now) && !isLockedOut(deliveryDate, now, lockoutTime);
}
