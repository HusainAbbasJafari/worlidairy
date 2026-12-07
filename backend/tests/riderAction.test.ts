import { describe, expect, test } from 'vitest';
import { actionTiming, nextStep } from '../src/domain/riderAction.js';

const at = (ist: string) => new Date(`${ist}+05:30`);
const MIN = 60_000;
const base = { deliveryDate: '2026-12-09', lockoutTime: '07:00' };

describe('when a rider action happened', () => {
  test('marked online before 7 AM is accepted', () => {
    expect(actionTiming({ ...base, receivedAt: at('2026-12-09T06:40:00'), ageMs: 0 })).toEqual({ ok: true, at: at('2026-12-09T06:40:00') });
  });

  test('marked offline at 6:55 and synced at 7:20 is accepted, timed by the age the app measured', () => {
    const result = actionTiming({ ...base, receivedAt: at('2026-12-09T07:20:00'), ageMs: 25 * MIN });
    expect(result).toEqual({ ok: true, at: at('2026-12-09T06:55:00') });
  });

  test('marked at 7:05 is refused, whatever the phone clock says', () => {
    const result = actionTiming({ ...base, receivedAt: at('2026-12-09T07:20:00'), ageMs: 15 * MIN });
    expect(result.ok).toBe(false);
  });

  test('synced after the lockout without a measured age is refused', () => {
    const result = actionTiming({ ...base, receivedAt: at('2026-12-09T07:20:00') });
    expect(result).toMatchObject({ ok: false });
    expect((result as { message: string }).message).toContain('cannot be checked');
  });

  test('without a measured age, an action arriving before the lockout uses the server time', () => {
    expect(actionTiming({ ...base, receivedAt: at('2026-12-09T06:10:00') })).toEqual({ ok: true, at: at('2026-12-09T06:10:00') });
  });

  test('an age that is negative or more than a day is ignored', () => {
    expect(actionTiming({ ...base, receivedAt: at('2026-12-09T07:20:00'), ageMs: -5 }).ok).toBe(false);
    expect(actionTiming({ ...base, receivedAt: at('2026-12-09T07:20:00'), ageMs: 25 * 60 * MIN }).ok).toBe(false);
  });

  test("tomorrow's stop cannot be marked today", () => {
    expect(actionTiming({ ...base, receivedAt: at('2026-12-08T21:00:00'), ageMs: 0 }).ok).toBe(false);
  });
});

describe('what an action does to a stop', () => {
  test('the first Delivered charges', () => {
    expect(nextStep({ status: 'PENDING', reason: null }, 'DELIVERED')).toMatchObject({ ok: true, change: true, charge: true });
  });

  test('Delivered twice charges once', () => {
    expect(nextStep({ status: 'DELIVERED', reason: null }, 'DELIVERED')).toMatchObject({ ok: true, change: false, charge: false });
  });

  test('Not delivered never charges', () => {
    expect(nextStep({ status: 'PENDING', reason: null }, 'NOT_DELIVERED')).toMatchObject({ ok: true, charge: false });
  });

  test('a stop the sweep closed at 7 AM can still be delivered by an action verified as earlier', () => {
    expect(nextStep({ status: 'NOT_DELIVERED', reason: 'MISSED_WINDOW' }, 'DELIVERED')).toMatchObject({ ok: true, charge: true });
  });

  test('a delivered stop cannot be turned into Not delivered', () => {
    expect(nextStep({ status: 'DELIVERED', reason: null }, 'NOT_DELIVERED').ok).toBe(false);
  });

  test('a low-balance order cannot be marked', () => {
    expect(nextStep({ status: 'NOT_DELIVERED', reason: 'LOW_BALANCE' }, 'DELIVERED').ok).toBe(false);
  });
});
