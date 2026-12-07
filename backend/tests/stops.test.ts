import { describe, expect, test } from 'vitest';
import { planStops, type StopCustomer } from '../src/domain/stops.js';

const prices = new Map([
  ['milk', 6000],
  ['curd', 6000],
]);

const customer = (over: Partial<StopCustomer> = {}): StopCustomer => ({
  id: 'c1',
  riderId: 'r1',
  routeOrder: 3,
  availablePaise: 100_000,
  subscriptions: [
    { productId: 'milk', frequency: 'DAILY', weekdays: [], startDate: '2026-12-01', quantities: [{ effectiveFrom: '2026-12-01', quantity: 2 }], pauses: [] },
  ],
  addOns: [],
  ...over,
});

describe('planning a day of stops', () => {
  test('a stop carries its rider, route position, items and frozen prices', () => {
    const [stop] = planStops('2026-12-09', [customer({ addOns: [{ productId: 'curd', quantity: 1, date: '2026-12-09' }] })], prices);
    expect(stop).toMatchObject({ customerId: 'c1', riderId: 'r1', routeOrder: 3, totalPaise: 18000, lowBalance: false });
    expect(stop!.items).toEqual([
      { productId: 'milk', quantity: 2, unitPricePaise: 6000 },
      { productId: 'curd', quantity: 1, unitPricePaise: 6000 },
    ]);
  });

  test('a skipped day makes no stop', () => {
    const skipped = customer();
    skipped.subscriptions[0]!.pauses = [{ fromDate: '2026-12-09', toDate: '2026-12-09' }];
    expect(planStops('2026-12-09', [skipped], prices)).toEqual([]);
  });

  test('a wallet that cannot cover the whole order is not sent out', () => {
    expect(planStops('2026-12-09', [customer({ availablePaise: 11999 })], prices)[0]!.lowBalance).toBe(true);
    expect(planStops('2026-12-09', [customer({ availablePaise: 12000 })], prices)[0]!.lowBalance).toBe(false);
  });
});
