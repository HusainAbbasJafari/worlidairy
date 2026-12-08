import { expect, test } from 'vitest';
import { assertCanTry, clearWrong, MAX_WRONG, recordWrong, WINDOW_MS } from '../src/auth/attempts.js';

test('wrong tries pause a key until the window ends', () => {
  const t = 1_000_000;
  for (let i = 0; i < MAX_WRONG - 1; i++) recordWrong('k1', t);
  expect(() => assertCanTry('k1', t)).not.toThrow();
  recordWrong('k1', t);
  expect(() => assertCanTry('k1', t + 60_000)).toThrow(/Try again in 14 minutes/);
  expect(() => assertCanTry('k1', t + WINDOW_MS)).not.toThrow();
});

test('a correct sign-in clears the count', () => {
  for (let i = 0; i < MAX_WRONG; i++) recordWrong('k2', 0);
  clearWrong('k2');
  expect(() => assertCanTry('k2', 0)).not.toThrow();
});
