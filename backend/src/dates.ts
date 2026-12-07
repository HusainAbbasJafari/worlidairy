// Conversions between IsoDate strings and the Date values Prisma uses for @db.Date columns.
import type { IsoDate } from './domain/time.js';

export const toDb = (date: IsoDate) => new Date(date);
export const fromDb = (date: Date): IsoDate => date.toISOString().slice(0, 10);
