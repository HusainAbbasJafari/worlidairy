const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Checks new cutoff and lockout times (IST, "HH:mm"). Returns a message to show, or null if they are fine.
 * The lockout is on the morning of the delivery day and the cutoff the evening before,
 * so the lockout must come earlier in the day than the cutoff.
 */
export function checkTimes(cutoffTime: string, lockoutTime: string): string | null {
  if (!CLOCK.test(cutoffTime)) return 'Enter the order cutoff as HH:mm, for example 20:00.';
  if (!CLOCK.test(lockoutTime)) return 'Enter the rider lockout as HH:mm, for example 07:00.';
  if (lockoutTime >= cutoffTime) return 'The rider lockout must be earlier in the day than the order cutoff.';
  return null;
}
