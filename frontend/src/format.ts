// Dates arrive from the server as IST calendar days, "YYYY-MM-DD".
// They are formatted as UTC so the phone's own time zone cannot shift them by a day.
const dayFormat = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const formatDay = (date: string) => dayFormat.format(new Date(date));

const timeFormat = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** An instant as an IST clock time, "6:12 am", whatever the phone's time zone. */
export const formatTimeIst = (instant: string) => timeFormat.format(new Date(instant));

const dateTimeFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

/** An instant as an IST date and time, "8 Dec, 6:12 am". */
export const formatDateTimeIst = (instant: string) => dateTimeFormat.format(new Date(instant));

/** A wallet note from the server, with its "2026-12-08" days written as "Tue, 8 Dec". */
export const formatNote = (note: string) => note.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (day) => formatDay(day));

export const addDays =(date: string, days: number) =>
  new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

export const formatRupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** "20:00" -> "8:00 PM" */
export function formatClock(time: string) {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function frequencyLabel(frequency: string, weekdays: number[]) {
  if (frequency === 'DAILY') return 'Every day';
  if (frequency === 'ALTERNATE') return 'Alternate days';
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => weekdays.includes(d)).map((d) => WEEKDAY_NAMES[d]).join(', ');
}

/** How to reach someone: their number, or their email if they joined without one. */
export function contactLabel(person: { phone: string | null; email?: string | null }): string {
  if (person.phone) return `+91 ${person.phone}`;
  return person.email || 'No phone or email';
}
