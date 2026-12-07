import { expect, test } from 'vitest';
import { deliveredRate, routeStatus, type StatusStop } from '../src/domain/routeStatus.js';

const stop = (riderId: string | null, status: StatusStop['status'], reason: string | null = null, totalPaise = 6000): StatusStop => ({
  riderId,
  status,
  reason,
  totalPaise,
});

const stops = [
  stop('r1', 'DELIVERED'),
  stop('r1', 'DELIVERED', null, 9000),
  stop('r1', 'PENDING'),
  stop('r1', 'NOT_DELIVERED', 'GATE_LOCKED'),
  stop('r2', 'NOT_DELIVERED', 'MISSED_WINDOW'),
  stop('r2', 'NOT_DELIVERED', 'LOW_BALANCE'),
  stop(null, 'PENDING'),
];

test('counts each route and the whole day', () => {
  const { routes, total } = routeStatus(stops);
  expect(routes.get('r1')).toEqual({ delivered: 2, pending: 1, notDelivered: 1, reasons: { GATE_LOCKED: 1 }, heldBack: 0, revenuePaise: 15_000 });
  expect(routes.get('r2')).toEqual({ delivered: 0, pending: 0, notDelivered: 1, reasons: { MISSED_WINDOW: 1 }, heldBack: 1, revenuePaise: 0 });
  expect(routes.get('')).toMatchObject({ pending: 1 });
  expect(total).toMatchObject({ delivered: 2, pending: 2, notDelivered: 2, heldBack: 1, revenuePaise: 15_000 });
});

test('low-balance orders are counted apart, not as failed deliveries', () => {
  const { total } = routeStatus(stops);
  expect(total.reasons).toEqual({ GATE_LOCKED: 1, MISSED_WINDOW: 1 });
  expect(deliveredRate(total)).toBeCloseTo(2 / 6);
});

test('no rate on a day with nothing sent out', () => {
  expect(deliveredRate(routeStatus([stop('r1', 'NOT_DELIVERED', 'LOW_BALANCE')]).total)).toBeNull();
});
