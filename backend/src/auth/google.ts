import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { HttpError } from '../errors.js';

// Google's public signing keys. jose fetches and caches them.
const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

/** The OAuth client ids of our apps (web, Android, iOS), from GOOGLE_CLIENT_IDS, comma separated. */
export const googleClientIds = () =>
  (process.env.GOOGLE_CLIENT_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

export interface GoogleAccount {
  googleId: string;
  email: string;
  name: string | null;
}

/**
 * Checks an ID token from Google sign-in: signed by Google, issued for one of our apps, not expired,
 * with a verified email. Only then is it trusted. Nothing the app says about the user is used.
 */
export async function verifyGoogleIdToken(idToken: string, keys: JWTVerifyGetKey = googleKeys, audiences = googleClientIds()): Promise<GoogleAccount> {
  if (audiences.length === 0) throw new HttpError(503, 'Google sign-in is not set up yet.');
  let payload;
  try {
    ({ payload } = await jwtVerify(idToken, keys, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: audiences }));
  } catch {
    throw new HttpError(401, 'Google sign-in could not be confirmed. Please try again.');
  }
  if (!payload.sub || typeof payload.email !== 'string' || payload.email_verified !== true) {
    throw new HttpError(401, 'Your Google account has no verified email.');
  }
  return { googleId: payload.sub, email: payload.email.toLowerCase(), name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : null };
}
