import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.js';

/**
 * Neon's connection strings say sslmode=require, which pg already treats as verify-full (and warns about).
 * Saying verify-full outright keeps that behaviour: the server's certificate is checked.
 */
export function strictSsl(url: string | undefined): string | undefined {
  return url?.replace(/([?&]sslmode=)(prefer|require|verify-ca)\b/, '$1verify-full');
}

// Import './env.js' first (src/index.ts does) so DATABASE_URL is set.
export const db = new PrismaClient({
  adapter: new PrismaPg(
    {
      connectionString: strictSsl(process.env.DATABASE_URL),
      max: 10,
      // Opening a connection to the database takes several round trips, so idle ones are kept for a while
      // (pg's default closes them after 10 seconds). Neon closes them itself when the database sleeps.
      idleTimeoutMillis: 5 * 60_000,
      // A sleeping Neon database takes a few seconds to wake; give up on a connection after 15.
      connectionTimeoutMillis: 15_000,
      keepAlive: true,
    },
    { onPoolError: (e) => console.warn('Database connection closed:', e.message) },
  ),
});
