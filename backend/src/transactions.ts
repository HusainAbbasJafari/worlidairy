/** The database is far away, so transactions get a long timeout. */
export const LONG_TRANSACTION = { maxWait: 20_000, timeout: 60_000 };

/** A unique key was already taken (Prisma's code for a Postgres unique violation). */
export const isDuplicateKey = (e: unknown) => (e as { code?: string }).code === 'P2002';
