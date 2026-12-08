import { expect, test } from 'vitest';
import { formatAddress, isServedPincode } from '../src/domain/address.js';

test('the parts make one line for the rider, in the order they walk it', () => {
  expect(formatAddress({ flat: 'Flat 102', building: 'Sea Breeze Towers', area: 'Worli Sea Face', landmark: 'Atria Mall', pincode: '400018' })).toBe(
    'Flat 102, Sea Breeze Towers, Worli Sea Face, near Atria Mall, Mumbai 400018',
  );
});

test('an empty landmark is left out', () => {
  expect(formatAddress({ flat: ' 4B ', building: 'Palm Grove', area: 'Lower Parel', landmark: '', pincode: '400013' })).toBe(
    '4B, Palm Grove, Lower Parel, Mumbai 400013',
  );
});

test('only Mumbai pincodes are served', () => {
  expect(isServedPincode('400018')).toBe(true);
  expect(isServedPincode('400104')).toBe(true);
  expect(isServedPincode('400000')).toBe(false);
  expect(isServedPincode('400105')).toBe(false);
  expect(isServedPincode('560001')).toBe(false);
  expect(isServedPincode('40001')).toBe(false);
});
