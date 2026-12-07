import { istDate, type IsoDate } from './time.js';

/** The instant an IST clock time happens on an IST day: ("2026-12-09", "07:00") -> 01:30 UTC. */
export const istInstant = (date: IsoDate, time: string) => new Date(`${date}T${time}:00+05:30`);

const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type Timing = { ok: true; at: Date } | { ok: false; message: string };

/**
 * When a rider's action happened, by the server's clock, and whether it beat the lockout.
 *
 * The phone's wall clock is never trusted: the rider could change it. Instead the app measures how long
 * ago the action was taken with a clock the rider cannot change (time since the app started), and
 * the server subtracts that age from the moment it received the action. If the app was restarted
 * before syncing, the age is lost; such an action is accepted only if it arrives before the lockout.
 */
export function actionTiming(input: { deliveryDate: IsoDate; lockoutTime: string; receivedAt: Date; ageMs?: number | null }): Timing {
  const { deliveryDate, lockoutTime, receivedAt, ageMs } = input;
  const lockoutAt = istInstant(deliveryDate, lockoutTime);
  const at = ageMs != null && ageMs >= 0 && ageMs <= MAX_AGE_MS ? new Date(receivedAt.getTime() - ageMs) : null;

  if (receivedAt < lockoutAt) {
    const when = at ?? receivedAt;
    if (istDate(when) !== deliveryDate) return { ok: false, message: `This stop is for ${deliveryDate}.` };
    return { ok: true, at: when };
  }
  if (!at) {
    return { ok: false, message: `Synced after the ${lockoutTime} lockout, and the app restarted in between, so the time it was marked cannot be checked.` };
  }
  if (istDate(at) !== deliveryDate || at >= lockoutAt) {
    return { ok: false, message: `Marked after the ${lockoutTime} lockout.` };
  }
  return { ok: true, at };
}

type Status = 'PENDING' | 'DELIVERED' | 'NOT_DELIVERED';

export type Step =
  | { ok: true; change: boolean; charge: boolean; message: string }
  | { ok: false; message: string };

/**
 * What a Delivered / Not delivered action does to a stop. A stop is charged at most once:
 * only the first move to Delivered charges, and a delivered stop never goes back.
 */
export function nextStep(current: { status: Status; reason: string | null }, action: 'DELIVERED' | 'NOT_DELIVERED'): Step {
  if (current.reason === 'LOW_BALANCE') return { ok: false, message: 'This order was not sent out: the wallet balance was too low.' };
  if (current.status === 'DELIVERED') {
    return action === 'DELIVERED'
      ? { ok: true, change: false, charge: false, message: 'Already delivered.' }
      : { ok: false, message: 'Already delivered and charged. Ask the admin if it needs a refund.' };
  }
  if (action === 'DELIVERED') return { ok: true, change: true, charge: true, message: 'Delivered.' };
  return { ok: true, change: true, charge: false, message: 'Marked not delivered. The customer is not charged.' };
}
