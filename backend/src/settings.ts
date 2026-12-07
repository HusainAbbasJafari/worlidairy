import { db } from './db.js';

export function getSettings() {
  return db.settings.upsert({ where: { id: 1 }, update: {}, create: {} });
}
