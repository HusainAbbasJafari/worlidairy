import { db } from './db.js';
import type { Settings } from './generated/prisma/client.js';

// Nearly every request needs the cutoff and lockout times, and they change only when the admin saves them.
// One server process serves the app, so a copy in memory is kept, refreshed now and then in case
// the row is changed by hand in the database.
const FRESH_MS = 60_000;
let cached: { at: number; value: Promise<Settings> } | null = null;

export function getSettings(): Promise<Settings> {
  if (!cached || Date.now() - cached.at > FRESH_MS) {
    const value = db.settings.upsert({ where: { id: 1 }, update: {}, create: {} });
    cached = { at: Date.now(), value };
    // A failed read is not kept: the next request tries again.
    value.catch(() => (cached = null));
  }
  return cached.value;
}

/** Saves new times; every request from now on uses them. */
export async function saveSettings(times: { cutoffTime: string; lockoutTime: string }): Promise<Settings> {
  const saved = await db.settings.upsert({ where: { id: 1 }, update: times, create: { id: 1, ...times } });
  cached = { at: Date.now(), value: Promise.resolve(saved) };
  return saved;
}
