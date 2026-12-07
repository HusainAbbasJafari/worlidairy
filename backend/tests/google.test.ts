import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { beforeAll, expect, test } from 'vitest';
import { verifyGoogleIdToken } from '../src/auth/google.js';

// A key pair standing in for Google's signing keys.
let keys: ReturnType<typeof createLocalJWKSet>;
let sign: (claims: Record<string, unknown>, options?: { issuer?: string; audience?: string; expires?: string }) => Promise<string>;
let otherKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  otherKey = (await generateKeyPair('RS256')).privateKey;
  keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' }] });
  sign = (claims, { issuer = 'https://accounts.google.com', audience = 'web-client', expires = '1h' } = {}, key: CryptoKey = pair.privateKey) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer(issuer).setAudience(audience).setSubject('google-123').setIssuedAt().setExpirationTime(expires).sign(key);
});

const audiences = ['web-client', 'android-client'];
const verified = { email: 'Asha@Gmail.com', email_verified: true, name: 'Asha Mehta' };

test('a token signed by Google for one of our apps gives the account', async () => {
  expect(await verifyGoogleIdToken(await sign(verified), keys, audiences)).toEqual({ googleId: 'google-123', email: 'asha@gmail.com', name: 'Asha Mehta' });
  expect((await verifyGoogleIdToken(await sign(verified, { audience: 'android-client' }), keys, audiences)).googleId).toBe('google-123');
});

test('a token made for another app is refused', async () => {
  await expect(verifyGoogleIdToken(await sign(verified, { audience: 'someone-else' }), keys, audiences)).rejects.toMatchObject({ status: 401 });
});

test('a token not issued by Google, expired, or signed with another key is refused', async () => {
  await expect(verifyGoogleIdToken(await sign(verified, { issuer: 'https://evil.example.com' }), keys, audiences)).rejects.toMatchObject({ status: 401 });
  await expect(verifyGoogleIdToken(await sign(verified, { expires: '-1m' }), keys, audiences)).rejects.toMatchObject({ status: 401 });
  const forged = await new SignJWT(verified).setProtectedHeader({ alg: 'RS256', kid: 'k1' }).setIssuer('https://accounts.google.com').setAudience('web-client').setSubject('google-123').setExpirationTime('1h').sign(otherKey);
  await expect(verifyGoogleIdToken(forged, keys, audiences)).rejects.toMatchObject({ status: 401 });
  await expect(verifyGoogleIdToken('not-a-token', keys, audiences)).rejects.toMatchObject({ status: 401 });
});

test('an unverified email is refused, so nobody can claim an account by its email', async () => {
  await expect(verifyGoogleIdToken(await sign({ ...verified, email_verified: false }), keys, audiences)).rejects.toMatchObject({ status: 401 });
});

test('without client ids configured, Google sign-in is off', async () => {
  await expect(verifyGoogleIdToken(await sign(verified), keys, [])).rejects.toMatchObject({ status: 503 });
});
