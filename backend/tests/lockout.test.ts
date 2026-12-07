import { describe, expect, test } from 'vitest';
import { canMarkDelivered, isLockedOut } from '../src/domain/lockout.js';

const at = (ist: string) => new Date(`${ist}+05:30`);

describe('rider lockout', () => {
  test('allows marking just before 7 AM', () => {
    expect(canMarkDelivered('2026-12-07', at('2026-12-07T06:59:59'), '07:00')).toBe(true);
  });

  test('blocks marking from 7 AM', () => {
    expect(canMarkDelivered('2026-12-07', at('2026-12-07T07:00:00'), '07:00')).toBe(false);
    expect(isLockedOut('2026-12-07', at('2026-12-07T07:00:00'), '07:00')).toBe(true);
  });

  test('past days are locked, future days are not open yet', () => {
    const now = at('2026-12-07T06:00:00');
    expect(isLockedOut('2026-12-06', now, '07:00')).toBe(true);
    expect(isLockedOut('2026-12-08', now, '07:00')).toBe(false);
    expect(canMarkDelivered('2026-12-08', now, '07:00')).toBe(false);
  });
});
