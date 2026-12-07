import { describe, expect, test } from 'vitest';
import { firstEditableDate, isLocked } from '../src/domain/cutoff.js';

const at = (ist: string) => new Date(`${ist}+05:30`);

describe('order cutoff', () => {
  test('before 8 PM, tomorrow can still be changed', () => {
    expect(firstEditableDate(at('2026-12-07T19:59:59'), '20:00')).toBe('2026-12-08');
  });

  test('from 8 PM, changes apply from the day after tomorrow', () => {
    expect(firstEditableDate(at('2026-12-07T20:00:00'), '20:00')).toBe('2026-12-09');
    expect(isLocked('2026-12-08', at('2026-12-07T20:05:00'), '20:00')).toBe(true);
  });

  test('uses the IST day even when UTC is still on the previous day', () => {
    // 01:00 IST on 8 Dec is 19:30 UTC on 7 Dec.
    expect(firstEditableDate(new Date('2026-12-07T19:30:00Z'), '20:00')).toBe('2026-12-09');
  });

  test('follows a changed cutoff setting', () => {
    expect(firstEditableDate(at('2026-12-07T20:30:00'), '21:00')).toBe('2026-12-08');
  });
});
