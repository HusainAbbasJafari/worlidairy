import { describe, expect, test } from 'vitest';
import { calendarDay } from '../src/domain/calendar.js';

const today = '2026-12-07';
const milk = {
  productId: 'milk',
  frequency: 'DAILY' as const,
  weekdays: [],
  startDate: '2026-12-01',
  quantities: [{ effectiveFrom: '2026-12-01', quantity: 1 }],
  pauses: [
    { fromDate: '2026-12-05', toDate: '2026-12-05' },
    { fromDate: '2026-12-10', toDate: '2026-12-11' },
  ],
};
const day = (date: string, delivery?: Parameters<typeof calendarDay>[2]) => calendarDay(date, today, delivery, [milk], []);

describe('delivery calendar', () => {
  test('a recorded delivery shows what the rider marked', () => {
    const items = [{ productId: 'milk', quantity: 1 }];
    expect(day('2026-12-06', { status: 'DELIVERED', reason: null, items }).status).toBe('DELIVERED');
    expect(day('2026-12-04', { status: 'NOT_DELIVERED', reason: 'GATE_LOCKED', items })).toMatchObject({
      status: 'NOT_DELIVERED',
      reason: 'GATE_LOCKED',
    });
  });

  test('a skipped day in the past shows as skipped', () => {
    expect(day('2026-12-05').status).toBe('SKIPPED');
  });

  test('future days follow the plan, including pauses', () => {
    expect(day('2026-12-09')).toMatchObject({ status: 'SCHEDULED', items: [{ productId: 'milk', quantity: 1 }] });
    expect(day('2026-12-10').status).toBe('SKIPPED');
  });

  test('days before the subscription started have nothing', () => {
    expect(day('2026-11-30').status).toBe('NONE');
  });
});
