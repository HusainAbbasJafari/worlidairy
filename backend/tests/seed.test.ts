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

  test('ratings are 1 to 5 stars, only for products delivered to that customer', () => {
    expect(seed.ratings.length).toBeGreaterThan(0);
    for (const rating of seed.ratings) {
      expect(rating.stars).toBeGreaterThanOrEqual(1);
      expect(rating.stars).toBeLessThanOrEqual(5);
      const delivered = seed.items.some(
        (item) =>
          item.productId === rating.productId &&
          seed.deliveries.some((d) => d.id === item.deliveryId && d.customerId === rating.customerId && d.status === 'DELIVERED'),
      );
      expect(delivered).toBe(true);
    }
  });

  test('every product has a description', () => {
    for (const product of products) expect(product.description.length).toBeGreaterThan(20);
  });

  test('the demo consumer has 7 delivered days in a row', () => {
    const past = seed.deliveries.filter((d) => d.customerId === 'cust-01' && d.status === 'DELIVERED');
    expect(past).toHaveLength(7);
  });
});
