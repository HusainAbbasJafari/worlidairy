import type { IsoDate } from './time.js';

export interface StreakStop {
  date: IsoDate;
  status: 'PENDING' | 'DELIVERED' | 'NOT_DELIVERED';
  reason: string | null;
}

export interface Milestone {
  days: number;
  badge: string;
  /** Wallet credit when the streak first reaches `days`. */
  rewardPaise: number;
}

/** Each is earned once per customer, ever, even if a later streak reaches it again. */
export const MILESTONES: Milestone[] = [
  { days: 7, badge: 'First week', rewardPaise: 20_00 },
  { days: 30, badge: 'Monthly regular', rewardPaise: 60_00 },
  { days: 90, badge: 'Dairy devotee', rewardPaise: 200_00 },
];

export interface Streak {
  /** Delivered days in a row, counting back from the latest finished day. */
  days: number;
  /** The first delivered day of the streak; null when there is none. */
  since: IsoDate | null;
}

/**
 * The customer's current delivery streak.
 * - A delivered day adds one.
 * - A day held back for low balance (a failed payment) or not delivered for the customer's reasons ends it.
 * - A day with no stop (skipped, vacation, or not a delivery day) leaves it as it is.
 * - A stop still pending, or missed because the rider ran out of time (the dairy's fault), leaves it as it is.
 */
export function currentStreak(stops: StreakStop[]): Streak {
  let days = 0;
  let since: IsoDate | null = null;
  for (const stop of [...stops].sort((a, b) => b.date.localeCompare(a.date))) {
    if (stop.status === 'PENDING') continue;
    if (stop.status === 'NOT_DELIVERED') {
      if (stop.reason === 'MISSED_WINDOW') continue;
      break;
    }
    days += 1;
    since = stop.date;
  }
  return { days, since };
}

/** Milestones the streak has reached that the customer has not been rewarded for yet. */
export const milestonesDue = (streakDays: number, earned: number[]) =>
  MILESTONES.filter((m) => m.days <= streakDays && !earned.includes(m.days));

/** The next milestone above the streak; null after the last one. */
export const nextMilestone = (streakDays: number) => MILESTONES.find((m) => m.days > streakDays) ?? null;
