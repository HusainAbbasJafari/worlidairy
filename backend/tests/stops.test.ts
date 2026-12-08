import { describe, expect, test } from 'vitest';
import type { IntroProgress } from '../src/domain/offers.js';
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
    expect(stop).toMatchObject({ customerId: 'c1', riderId: 'r1', routeOrder: 3, totalPaise: 18000, discountPaise: 0, intro: null, lowBalance: false });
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

describe('intro price at lock', () => {
  const welcome = (): IntroProgress => ({
    offer: {
      id: 'intro',
      name: 'Welcome week',
      type: 'INTRO_PRICE',
      valuePaise: 100,
      minRechargePaise: null,
      productId: 'milk',
      days: 7,
      newCustomersOnly: true,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      usageLimit: 1,
      active: true,
    },
    uses: 0,
    hasDelivered: false,
    daysUsed: 0,
  });

  test('one unit of the product is charged at the offer price, frozen with the order', () => {
    const [stop] = planStops('2026-12-09', [customer({ introOffers: [welcome()] })], prices);
    expect(stop).toMatchObject({ discountPaise: 5900, totalPaise: 6100, intro: { offerId: 'intro', useNumber: 1 } });
  });

  test('the wallet only has to cover the price after the offer', () => {
    expect(planStops('2026-12-09', [customer({ availablePaise: 6100, introOffers: [welcome()] })], prices)[0]!.lowBalance).toBe(false);
  });

  test('a stop held back for low balance does not use up an offer day', () => {
    const [stop] = planStops('2026-12-09', [customer({ availablePaise: 0, introOffers: [welcome()] })], prices);
    expect(stop).toMatchObject({ lowBalance: true, intro: null, discountPaise: 0 });
  });
});
