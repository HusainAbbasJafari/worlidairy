import type { IsoDate } from './time.js';

/** Warn the customer when the wallet pays for fewer delivery days than this. */
export const LOW_BALANCE_DAYS = 2;

export interface DayCost {
  date: IsoDate;
  costPaise: number;
}

export interface Coverage {
  /** Delivery days in a row, from the next one, that the balance pays for in full. */
  daysCovered: number;
  /** The first delivery day the balance cannot pay for; null if it covers every day looked at. */
  runsOutOn: IsoDate | null;
}

/**
 * How far the balance goes, spending it day by day in date order.
 * Days with nothing to deliver cost nothing and are not counted.
 * Stops that locked but are not charged yet must be in `days` too: that money is already spoken for.
 */
export function walletCoverage(balancePaise: number, days: DayCost[]): Coverage {
  let left = balancePaise;
  let daysCovered = 0;
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.costPaise <= 0) continue;
    if (left < day.costPaise) return { daysCovered, runsOutOn: day.date };
    left -= day.costPaise;
    daysCovered += 1;
  }
  return { daysCovered, runsOutOn: null };
}

/** True when an order is coming up that the wallet will fail to pay for within LOW_BALANCE_DAYS delivery days. */
export const isLowBalance = (coverage: Coverage) => coverage.runsOutOn !== null && coverage.daysCovered < LOW_BALANCE_DAYS;
