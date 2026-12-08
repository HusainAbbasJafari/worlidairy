import { describe, expect, test } from 'vitest';
import { decodeImage, MAX_IMAGE_BYTES, sniffImage } from '../src/images/decode.js';

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBPVP8 ')]);

describe('uploaded photos', () => {
  test('the type comes from the bytes themselves', () => {
    expect(sniffImage(jpeg)).toBe('image/jpeg');
    expect(sniffImage(png)).toBe('image/png');
    expect(sniffImage(webp)).toBe('image/webp');
    expect(sniffImage(Buffer.from('<svg onload=alert(1)>'))).toBeNull();
  });

  test('base64 and data: URLs are both read', () => {
    expect(decodeImage(jpeg.toString('base64')).contentType).toBe('image/jpeg');
    expect(decodeImage(`data:image/png;base64,${png.toString('base64')}`)).toMatchObject({ contentType: 'image/png' });
  });

  test('a file that only claims to be a photo is refused', () => {
    const html = `data:image/jpeg;base64,${Buffer.from('<html><script>alert(1)</script>').toString('base64')}`;
    expect(() => decodeImage(html)).toThrow(expect.objectContaining({ status: 415 }));
  });

  test('empty, unreadable and oversized photos are refused', () => {
    expect(() => decodeImage('')).toThrow();
    expect(() => decodeImage('not base64 at all!')).toThrow(expect.objectContaining({ status: 400 }));
    const big = Buffer.concat([jpeg, Buffer.alloc(MAX_IMAGE_BYTES)]);
    expect(() => decodeImage(big.toString('base64'))).toThrow(expect.objectContaining({ status: 413 }));
  });
});
