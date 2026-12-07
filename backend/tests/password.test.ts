import { expect, test } from 'vitest';
import { checkPassword, hashPassword, passwordProblem } from '../src/auth/password.js';

test('a password checks against its own hash only', async () => {
  const stored = await hashPassword('milk1234');
  expect(stored).toMatch(/^scrypt\$/);
  expect(stored).not.toContain('milk1234');
  expect(await checkPassword('milk1234', stored)).toBe(true);
  expect(await checkPassword('milk12345', stored)).toBe(false);
  expect(await checkPassword('', stored)).toBe(false);
});

test('the same password hashes differently each time (salted)', async () => {
  expect(await hashPassword('milk1234')).not.toBe(await hashPassword('milk1234'));
});

test('a damaged stored hash never matches', async () => {
  expect(await checkPassword('milk1234', 'nonsense')).toBe(false);
  expect(await checkPassword('milk1234', 'scrypt$$')).toBe(false);
});

test('weak passwords are refused', () => {
  expect(passwordProblem('short1')).toMatch(/8/);
  expect(passwordProblem('onlyletters')).toMatch(/letters and numbers/);
  expect(passwordProblem('12345678')).toMatch(/letters and numbers/);
  expect(passwordProblem('milk1234')).toBeNull();
});
