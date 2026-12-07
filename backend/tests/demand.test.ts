import { expect, test } from 'vitest';
import { demandSheet } from '../src/domain/demand.js';
import { checkTimes } from '../src/domain/settings.js';

const milk = (quantity: number) => ({ productId: 'milk', quantity, unitPricePaise: 6000 });
const curd = (quantity: number) => ({ productId: 'curd', quantity, unitPricePaise: 4000 });

test('adds up each product across customers', () => {
  const sheet = demandSheet([
    { customerId: 'a', items: [milk(2), curd(1)], lowBalance: false },
    { customerId: 'b', items: [milk(1)], lowBalance: false },
  ]);
  expect(sheet.lines).toEqual([
    { productId: 'milk', quantity: 3, customers: 2 },
    { productId: 'curd', quantity: 1, customers: 1 },
  ]);
  expect(sheet.stops).toBe(2);
  expect(sheet.totalPaise).toBe(3 * 6000 + 4000);
});

test('orders held back for low balance are not packed, but are listed apart', () => {
  const sheet = demandSheet([
    { customerId: 'a', items: [milk(2)], lowBalance: false },
    { customerId: 'b', items: [milk(4)], lowBalance: true },
  ]);
  expect(sheet.lines).toEqual([{ productId: 'milk', quantity: 2, customers: 1 }]);
  expect(sheet.heldBack).toEqual([{ productId: 'milk', quantity: 4, customers: 1 }]);
  expect(sheet.heldBackStops).toBe(1);
  expect(sheet.totalPaise).toBe(12_000);
});

test('an empty day is an empty sheet', () => {
  expect(demandSheet([])).toEqual({ lines: [], stops: 0, totalPaise: 0, heldBack: [], heldBackStops: 0 });
});

test('cutoff and lockout must be clock times, with the lockout earlier in the day', () => {
  expect(checkTimes('20:00', '07:00')).toBeNull();
  expect(checkTimes('21:30', '06:45')).toBeNull();
  expect(checkTimes('8 PM', '07:00')).toMatch(/cutoff/);
  expect(checkTimes('20:00', '7:00')).toMatch(/lockout/);
  expect(checkTimes('24:00', '07:00')).toMatch(/cutoff/);
  expect(checkTimes('06:00', '07:00')).toMatch(/earlier/);
  expect(checkTimes('07:00', '07:00')).toMatch(/earlier/);
});
