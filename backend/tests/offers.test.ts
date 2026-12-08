import { describe, expect, test } from 'vitest';
import { canStart, introDiscount, planIntro, rechargeBonus, type IntroProgress, type OfferRule } from '../src/domain/offers.js';

const bonus = (over: Partial<OfferRule> = {}): OfferRule => ({
  id: 'bonus',
  name: '₹100 bonus on ₹2,000',
  type: 'RECHARGE_BONUS',
  valuePaise: 100_00,
  minRechargePaise: 2000_00,
  productId: null,
  days: null,
  newCustomersOnly: false,
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  usageLimit: 2,
  active: true,
  ...over,
});

const intro = (over: Partial<OfferRule> = {}): OfferRule => ({
  ...bonus(),
  id: 'intro',
  name: 'Welcome week',
  type: 'INTRO_PRICE',
  valuePaise: 1_00,
  minRechargePaise: null,
  productId: 'milk',
  days: 7,
  newCustomersOnly: true,
  usageLimit: 1,
  ...over,
});

const fresh = { uses: 0, hasDelivered: false };
const milk = (quantity = 1) => [{ productId: 'milk', quantity, unitPricePaise: 60_00 }];

describe('who can start an offer', () => {
  test('only while it is switched on and between its start and end dates', () => {
    expect(canStart(bonus(), '2026-12-01', fresh)).toBe(true);
    expect(canStart(bonus(), '2026-12-31', fresh)).toBe(true);
    expect(canStart(bonus(), '2026-11-30', fresh)).toBe(false);
    expect(canStart(bonus(), '2027-01-01', fresh)).toBe(false);
    expect(canStart(bonus({ active: false }), '2026-12-10', fresh)).toBe(false);
  });

  test('never past the usage limit per customer', () => {
    expect(canStart(bonus(), '2026-12-10', { uses: 1, hasDelivered: true })).toBe(true);
    expect(canStart(bonus(), '2026-12-10', { uses: 2, hasDelivered: true })).toBe(false);
  });

  test('a new-customers-only offer is closed to anyone who has had a delivery', () => {
    expect(canStart(intro(), '2026-12-10', fresh)).toBe(true);
    expect(canStart(intro(), '2026-12-10', { uses: 0, hasDelivered: true })).toBe(false);
  });
});

describe('recharge bonus', () => {
  const unused = () => fresh;

  test('is paid only from the minimum recharge up', () => {
    expect(rechargeBonus([bonus()], 1999_00, '2026-12-10', unused)).toBeNull();
    expect(rechargeBonus([bonus()], 2000_00, '2026-12-10', unused)).toMatchObject({ bonusPaise: 100_00 });
  });

  test('picks the biggest bonus the customer can still use', () => {
    const big = bonus({ id: 'big', valuePaise: 300_00, minRechargePaise: 5000_00 });
    expect(rechargeBonus([bonus(), big], 5000_00, '2026-12-10', unused)!.offer.id).toBe('big');
    expect(rechargeBonus([bonus(), big], 3000_00, '2026-12-10', unused)!.offer.id).toBe('bonus');
    const bigUsedUp = (id: string) => (id === 'big' ? { uses: 2, hasDelivered: true } : fresh);
    expect(rechargeBonus([bonus(), big], 5000_00, '2026-12-10', bigUsedUp)!.offer.id).toBe('bonus');
  });

  test('ignores intro-price offers', () => {
    expect(rechargeBonus([intro()], 5000_00, '2026-12-10', unused)).toBeNull();
  });
});

describe('intro price', () => {
  const progress = (over: Partial<IntroProgress> = {}): IntroProgress => ({ offer: intro(), uses: 0, hasDelivered: false, daysUsed: 0, ...over });

  test('takes one unit of the product down to the offer price, however many are ordered', () => {
    expect(introDiscount(intro(), milk(1))).toBe(59_00);
    expect(introDiscount(intro(), milk(3))).toBe(59_00);
    expect(introDiscount(intro(), [{ productId: 'curd', quantity: 1, unitPricePaise: 60_00 }])).toBe(0);
  });

  test('never makes a unit cost less than nothing', () => {
    expect(introDiscount(intro({ valuePaise: 80_00 }), milk())).toBe(0);
  });

  test("a new customer's first order starts use 1", () => {
    expect(planIntro('2026-12-10', milk(), [progress()])).toEqual({ offerId: 'intro', useNumber: 1, discountPaise: 59_00 });
  });

  test('keeps going for the offer days, then stops', () => {
    expect(planIntro('2026-12-16', milk(), [progress({ uses: 1, hasDelivered: true, daysUsed: 6 })])).toMatchObject({ useNumber: 1 });
    expect(planIntro('2026-12-17', milk(), [progress({ uses: 1, hasDelivered: true, daysUsed: 7 })])).toBeNull();
  });

  test('a use under way finishes even after the end date, but not once switched off', () => {
    const ended = intro({ endDate: '2026-12-11' });
    expect(planIntro('2026-12-12', milk(), [progress({ offer: ended, uses: 1, hasDelivered: true, daysUsed: 2 })])).not.toBeNull();
    const off = intro({ active: false });
    expect(planIntro('2026-12-12', milk(), [progress({ offer: off, uses: 1, hasDelivered: true, daysUsed: 2 })])).toBeNull();
  });

  test('a day without the product does not use up a day or start the offer', () => {
    expect(planIntro('2026-12-10', [{ productId: 'curd', quantity: 1, unitPricePaise: 60_00 }], [progress()])).toBeNull();
  });

  test('an existing customer cannot start a new-customers-only offer', () => {
    expect(planIntro('2026-12-10', milk(), [progress({ hasDelivered: true })])).toBeNull();
  });

  test('a repeatable offer starts its next use only when the last one is over', () => {
    const twice = intro({ newCustomersOnly: false, usageLimit: 2 });
    expect(planIntro('2026-12-20', milk(), [progress({ offer: twice, uses: 1, hasDelivered: true, daysUsed: 7 })])).toMatchObject({ useNumber: 2 });
    expect(planIntro('2026-12-28', milk(), [progress({ offer: twice, uses: 2, hasDelivered: true, daysUsed: 7 })])).toBeNull();
  });
});
