import { expect, test } from 'vitest';
import { formatAddress, isIndianPincode } from '../src/domain/address.js';

test('the parts make one line for the rider, in the order they walk it', () => {
  expect(
    formatAddress({ flat: 'Flat 102', building: 'Sea Breeze Towers', area: 'Worli Sea Face', landmark: 'Atria Mall', city: 'Mumbai', state: 'Maharashtra', pincode: '400018' }),
  ).toBe('Flat 102, Sea Breeze Towers, Worli Sea Face, near Atria Mall, Mumbai, Maharashtra 400018');
});

test('an empty landmark is left out', () => {
  expect(formatAddress({ flat: ' 4B ', building: 'Palm Grove', area: 'MG Road', landmark: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' })).toBe(
    '4B, Palm Grove, MG Road, Bengaluru, Karnataka 560001',
  );
});

test('any Indian PIN code is served', () => {
  expect(isIndianPincode('400018')).toBe(true);
  expect(isIndianPincode('560001')).toBe(true);
  expect(isIndianPincode('110001')).toBe(true);
  expect(isIndianPincode('012345')).toBe(false);
  expect(isIndianPincode('40001')).toBe(false);
  expect(isIndianPincode('4000188')).toBe(false);
});
