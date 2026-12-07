import { expect, test } from 'vitest';
import { isLowBalance, walletCoverage } from '../src/domain/wallet.js';

const days = [
  { date: '2026-12-09', costPaise: 6000 },
  { date: '2026-12-10', costPaise: 0 }, // skipped
  { date: '2026-12-11', costPaise: 9000 },
  { date: '2026-12-12', costPaise: 6000 },
];

test('spends the balance day by day and stops at the first day it cannot pay for', () => {
  expect(walletCoverage(16_000, days)).toEqual({ daysCovered: 2, runsOutOn: '2026-12-12' });
});

test('a day with nothing to deliver is not counted', () => {
  expect(walletCoverage(6000, days)).toEqual({ daysCovered: 1, runsOutOn: '2026-12-11' });
});

test('does not skip ahead to a cheaper day after one it cannot pay for', () => {
  expect(walletCoverage(7000, days)).toEqual({ daysCovered: 1, runsOutOn: '2026-12-11' });
});

test('days are spent in date order whatever order they arrive in', () => {
  expect(walletCoverage(6000, [...days].reverse())).toEqual({ daysCovered: 1, runsOutOn: '2026-12-11' });
});

test('covers everything when the balance is large enough', () => {
  expect(walletCoverage(50_000, days)).toEqual({ daysCovered: 3, runsOutOn: null });
});

test('warns when fewer than 2 delivery days are paid for', () => {
  expect(isLowBalance(walletCoverage(6000, days))).toBe(true);
  expect(isLowBalance(walletCoverage(0, days))).toBe(true);
  expect(isLowBalance(walletCoverage(15_000, days))).toBe(false);
});

test('no warning when nothing is ordered, even with an empty wallet', () => {
  expect(isLowBalance(walletCoverage(0, []))).toBe(false);
  expect(isLowBalance(walletCoverage(0, [{ date: '2026-12-09', costPaise: 0 }]))).toBe(false);
});
