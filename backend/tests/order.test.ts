import { expect, test } from 'vitest';
import { orderFor } from '../src/domain/order.js';

const milk = {
  productId: 'milk',
  frequency: 'DAILY' as const,
  weekdays: [],
  startDate: '2026-12-01',
  quantities: [{ effectiveFrom: '2026-12-01', quantity: 2 }],
  pauses: [{ fromDate: '2026-12-09', toDate: '2026-12-09' }],
};
const extras = [
  { productId: 'milk', quantity: 1, date: '2026-12-08' },
  { productId: 'curd', quantity: 1, date: '2026-12-09' },
];

test('adds one-time extras to the subscription for that day only', () => {
  expect(orderFor('2026-12-08', [milk], extras)).toEqual([{ productId: 'milk', quantity: 3 }]);
});

test('a skipped day still delivers the add-on', () => {
  expect(orderFor('2026-12-09', [milk], extras)).toEqual([{ productId: 'curd', quantity: 1 }]);
});
