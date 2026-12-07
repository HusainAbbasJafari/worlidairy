import { describe, expect, test } from 'vitest';
import { quantityOn, type SubscriptionSchedule } from '../src/domain/schedule.js';

// 2026-12-07 is a Monday.
const base: SubscriptionSchedule = {
  frequency: 'DAILY',
  weekdays: [],
  startDate: '2026-12-07',
  quantities: [{ effectiveFrom: '2026-12-07', quantity: 2 }],
  pauses: [],
};

describe('subscription schedule', () => {
  test('nothing before the start date', () => {
    expect(quantityOn(base, '2026-12-06')).toBe(0);
    expect(quantityOn(base, '2026-12-07')).toBe(2);
  });

  test('alternate days count from the start date', () => {
    const sub = { ...base, frequency: 'ALTERNATE' as const };
    expect(quantityOn(sub, '2026-12-08')).toBe(0);
    expect(quantityOn(sub, '2026-12-09')).toBe(2);
  });

  test('chosen weekdays only', () => {
    const sub = { ...base, frequency: 'WEEKDAYS' as const, weekdays: [1, 3] };
    expect(quantityOn(sub, '2026-12-08')).toBe(0); // Tuesday
    expect(quantityOn(sub, '2026-12-09')).toBe(2); // Wednesday
  });

  test('a pause covers both ends of the range', () => {
    const sub = { ...base, pauses: [{ fromDate: '2026-12-08', toDate: '2026-12-10' }] };
    expect(quantityOn(sub, '2026-12-08')).toBe(0);
    expect(quantityOn(sub, '2026-12-10')).toBe(0);
    expect(quantityOn(sub, '2026-12-11')).toBe(2);
  });

  test('a quantity change applies only from its effective date', () => {
    const sub = { ...base, quantities: [...base.quantities, { effectiveFrom: '2026-12-09', quantity: 3 }] };
    expect(quantityOn(sub, '2026-12-08')).toBe(2);
    expect(quantityOn(sub, '2026-12-09')).toBe(3);
  });
});
