import { z } from 'zod';

/** A calendar month, "YYYY-MM". Defaults to `current` when missing. */
export const month = (current: string) =>
  z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Pick a valid month.')
    .default(current);
