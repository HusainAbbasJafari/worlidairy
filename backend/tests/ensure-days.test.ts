import { beforeEach, expect, test, vi } from 'vitest';
import { ensureDeliveryDays, forgetLastRun } from '../src/delivery/engine.js';

// Counts the reads and the missed-window sweeps; every read is a little slow, like a far-away database.
const { fake, calls } = vi.hoisted(() => {
  const calls = { plans: 0, sweeps: 0 };
  const slow = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 20));
  const fake: any = {
    settings: { upsert: async () => ({ cutoffTime: '20:00', lockoutTime: '07:00' }) },
    customer: { findMany: async () => (calls.plans++, slow([])) },
    product: { findMany: async () => slow([]) },
    offer: { findMany: async () => slow([]) },
    delivery: {
      findMany: async () => slow([]),
      updateMany: async () => (calls.sweeps++, slow({ count: 0 })),
    },
  };
  return { fake, calls };
});
vi.mock('../src/db.js', () => ({ db: fake }));

beforeEach(() => {
  forgetLastRun();
  calls.plans = 0;
  calls.sweeps = 0;
});

const at = (ist: string) => new Date(`${ist}+05:30`);

test('many requests at once share one run instead of each locking the day', async () => {
  const now = at('2026-12-09T21:00:00');
  await Promise.all(Array.from({ length: 10 }, () => ensureDeliveryDays(now)));
  // After the cutoff, today and tomorrow are locked: one plan each, and one sweep.
  expect(calls.plans).toBe(2);
  expect(calls.sweeps).toBe(1);
});

test('a later call within the minute does nothing, and a new day runs again', async () => {
  await ensureDeliveryDays(at('2026-12-09T10:00:00'));
  await ensureDeliveryDays(at('2026-12-09T10:00:30'));
  expect(calls.sweeps).toBe(1);
  await ensureDeliveryDays(at('2026-12-10T10:00:00'));
  expect(calls.sweeps).toBe(2);
});
