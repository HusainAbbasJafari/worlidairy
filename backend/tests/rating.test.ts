import { describe, expect, test } from 'vitest';
import { ratingSummary } from '../src/domain/rating.js';

describe('product rating', () => {
  test('no ratings shows no average', () => {
    expect(ratingSummary(0, 0)).toEqual({ average: null, count: 0 });
  });

  test('rounds the average to one decimal', () => {
    expect(ratingSummary(5 + 4 + 4, 3)).toEqual({ average: 4.3, count: 3 });
    expect(ratingSummary(5 + 4, 2)).toEqual({ average: 4.5, count: 2 });
  });

  test('a single rating is shown as it is', () => {
    expect(ratingSummary(3, 1)).toEqual({ average: 3, count: 1 });
  });
});
