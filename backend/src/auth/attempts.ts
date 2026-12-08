import { HttpError } from '../errors.js';

/** Wrong codes or passwords allowed for one phone, email or account before it is paused. */
export const MAX_WRONG = 5;
export const WINDOW_MS = 15 * 60_000;

// Kept in memory: one server process serves the app, and a restart only gives a guesser a fresh 5 tries.
const wrong = new Map<string, { count: number; until: number }>();

/** Refuses at once while too many wrong tries were made for this key. Call before checking the code or password. */
export function assertCanTry(key: string, now = Date.now()) {
  const entry = wrong.get(key);
  if (!entry) return;
  if (entry.until <= now) {
    wrong.delete(key);
    return;
  }
  if (entry.count >= MAX_WRONG) {
    const minutes = Math.ceil((entry.until - now) / 60_000);
    throw new HttpError(429, `Too many wrong tries. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`);
  }
}

/** Counts a wrong code or password. The window starts at the first wrong try. */
export function recordWrong(key: string, now = Date.now()) {
  const entry = wrong.get(key);
  if (!entry || entry.until <= now) wrong.set(key, { count: 1, until: now + WINDOW_MS });
  else entry.count++;
  // Never let the map grow without end: drop entries that have expired.
  if (wrong.size > 10_000) for (const [k, e] of wrong) if (e.until <= now) wrong.delete(k);
}

/** A correct sign-in clears the count. */
export const clearWrong = (key: string) => wrong.delete(key);

/** Runs `check` (which throws on a wrong code or password) with the limit around it. */
export async function limited<T>(key: string, check: () => T | Promise<T>): Promise<T> {
  assertCanTry(key);
  try {
    const result = await check();
    clearWrong(key);
    return result;
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) recordWrong(key);
    throw e;
  }
}
