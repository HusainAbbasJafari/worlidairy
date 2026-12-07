import { describe, expect, test } from 'vitest';
import { buildSeed, products, staff } from '../src/seed/data.js';

const seed = buildSeed('2026-12-07');

describe('seed data', () => {
  test('meets the minimum sizes', () => {
    expect(products.length).toBeGreaterThanOrEqual(6);
    expect(seed.customers.length).toBeGreaterThanOrEqual(20);
    expect(staff.filter((s) => s.role === 'RIDER')).toHaveLength(2);
    expect(new Set(seed.deliveries.map((d) => d.date.toISOString())).size).toBe(8); // 7 past days + today
  });

  test('each wallet balance equals the sum of its entries and is never negative', () => {
    for (const customer of seed.customers) {
      const sum = seed.transactions
        .filter((t) => t.customerId === customer.id)
        .reduce((total, t) => total + t.amountPaise, 0);
      expect(seed.balances[customer.id]).toBe(sum);
      expect(sum).toBeGreaterThanOrEqual(0);
    }
  });

  test('the demo consumer has 7 delivered days in a row', () => {
    const past = seed.deliveries.filter((d) => d.customerId === 'cust-01' && d.status === 'DELIVERED');
    expect(past).toHaveLength(7);
  });
});
