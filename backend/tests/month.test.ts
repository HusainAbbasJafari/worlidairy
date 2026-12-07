import { expect, test } from 'vitest';
import { month } from '../src/customer/month.js';

test('calendar month parameter', () => {
  const schema = month('2026-12');
  expect(schema.parse(undefined)).toBe('2026-12');
  expect(schema.parse('2026-11')).toBe('2026-11');
  expect(schema.parse('2027-01')).toBe('2027-01');
  expect(() => schema.parse('2026-13')).toThrow();
  expect(() => schema.parse('2026-1')).toThrow();
});
