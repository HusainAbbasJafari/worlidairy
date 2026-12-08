import { HttpError } from '../errors.js';

/** Largest photo accepted. Phones' photos are shrunk in the app first, so this is generous. */
export const MAX_IMAGE_BYTES = 1_500_000;

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

/** The type a file really is, from its first bytes. What the sender claims is never trusted. */
export function sniffImage(data: Buffer): ImageType | null {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'image/jpeg';
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** A photo sent as base64 (or a data: URL), checked: a JPEG, PNG or WebP of at most MAX_IMAGE_BYTES. */
export function decodeImage(base64: string): { contentType: ImageType; data: Buffer } {
  const body = base64.replace(/^data:[^;,]*;base64,/, '');
  if (!/^[A-Za-z0-9+/=\s]+$/.test(body)) throw new HttpError(400, 'That photo could not be read.');
  const data = Buffer.from(body, 'base64');
  if (data.length === 0) throw new HttpError(400, 'That photo is empty.');
  if (data.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'That photo is too large. Pick one under 1.5 MB.');
  const contentType = sniffImage(data);
  if (!contentType) throw new HttpError(415, 'Use a JPEG, PNG or WebP photo.');
  return { contentType, data };
}
