import { expect, test, vi } from 'vitest';
import { safeReturnUrl } from '../src/payments/checkoutPage.js';

vi.mock('../src/db.js', () => ({ db: {} }));

test('returns to the app scheme and to Expo Go', () => {
  expect(safeReturnUrl('worlidairy://customer/wallet')).toBe('worlidairy://customer/wallet');
  expect(safeReturnUrl('exp://192.168.1.5:8081/--/customer/wallet')).toBe('exp://192.168.1.5:8081/--/customer/wallet');
});

test('returns only to the web app origins that are allowed', () => {
  process.env.APP_WEB_ORIGINS = 'http://localhost:8081, https://app.example.in';
  expect(safeReturnUrl('http://localhost:8081/customer/wallet')).toBe('http://localhost:8081/customer/wallet');
  expect(safeReturnUrl('https://app.example.in/customer/wallet')).toBe('https://app.example.in/customer/wallet');
  expect(safeReturnUrl('https://evil.example.com/customer/wallet')).toBeNull();
  expect(safeReturnUrl('https://app.example.in.evil.com/')).toBeNull();
});

test('ignores junk and other schemes', () => {
  expect(safeReturnUrl('javascript:alert(1)')).toBeNull();
  expect(safeReturnUrl('not a url')).toBeNull();
  expect(safeReturnUrl(undefined)).toBeNull();
  expect(safeReturnUrl(['worlidairy://x'])).toBeNull();
});
