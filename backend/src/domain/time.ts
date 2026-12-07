// All business dates and times are in IST, whatever the server's or phone's time zone.
// India has no daylight saving, so IST is always UTC+05:30.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** An IST calendar day, "YYYY-MM-DD". Strings in this format compare correctly with < and >. */
export type IsoDate = string;

function toIstClock(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString();
}

export function istDate(instant: Date): IsoDate {
  return toIstClock(instant).slice(0, 10);
}

/** "HH:mm" in IST. */
export function istTime(instant: Date): string {
  return toIstClock(instant).slice(11, 16);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

/** 0 = Sunday ... 6 = Saturday. */
export function weekday(date: IsoDate): number {
  return new Date(date).getUTCDay();
}
