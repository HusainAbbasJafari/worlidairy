import { describe, expect, test } from 'vitest';
import { currentStreak, milestonesDue, nextMilestone, type StreakStop } from '../src/domain/streak.js';

const delivered = (date: string): StreakStop => ({ date, status: 'DELIVERED', reason: null });
const failed = (date: string, reason: string): StreakStop => ({ date, status: 'NOT_DELIVERED', reason });

describe('delivery streak', () => {
  test('counts delivered days in a row, latest first', () => {
    expect(currentStreak([delivered('2026-12-03'), delivered('2026-12-01'), delivered('2026-12-02')])).toEqual({ days: 3, since: '2026-12-01' });
  });

  test('no deliveries, no streak', () => {
    expect(currentStreak([])).toEqual({ days: 0, since: null });
  });

  test('a failed payment (held back for low balance) ends it', () => {
    const stops = [delivered('2026-12-01'), failed('2026-12-02', 'LOW_BALANCE'), delivered('2026-12-03')];
    expect(currentStreak(stops)).toEqual({ days: 1, since: '2026-12-03' });
  });

  test('a delivery the customer missed ends it', () => {
    expect(currentStreak([delivered('2026-12-01'), failed('2026-12-02', 'GATE_LOCKED')]).days).toBe(0);
  });

  test('a skip or vacation leaves no stop, so the streak waits: it neither breaks nor grows', () => {
    expect(currentStreak([delivered('2026-12-01'), delivered('2026-12-10')])).toEqual({ days: 2, since: '2026-12-01' });
  });

  test("the rider missing the 7 AM window is the dairy's fault and does not break it", () => {
    expect(currentStreak([delivered('2026-12-01'), failed('2026-12-02', 'MISSED_WINDOW'), delivered('2026-12-03')]).days).toBe(2);
  });

  test("today's stop still on its way does not count yet", () => {
    expect(currentStreak([delivered('2026-12-01'), { date: '2026-12-02', status: 'PENDING', reason: null }]).days).toBe(1);
  });
});

describe('milestones', () => {
  test('are due once reached', () => {
    expect(milestonesDue(6, []).map((m) => m.days)).toEqual([]);
    expect(milestonesDue(7, []).map((m) => m.days)).toEqual([7]);
    expect(milestonesDue(31, []).map((m) => m.days)).toEqual([7, 30]);
  });

  test('are never due twice, even when a new streak reaches them again', () => {
    expect(milestonesDue(8, [7])).toEqual([]);
    expect(milestonesDue(30, [7])).toEqual([expect.objectContaining({ days: 30 })]);
  });

  test('the next one to aim for', () => {
    expect(nextMilestone(0)?.days).toBe(7);
    expect(nextMilestone(7)?.days).toBe(30);
    expect(nextMilestone(90)).toBeNull();
  });
});
