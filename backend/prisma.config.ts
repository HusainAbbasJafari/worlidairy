import { defineConfig } from 'prisma/config';
import './src/env.js';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Migrations need a direct connection; the app itself uses the pooled DATABASE_URL.
  // Read directly (not via env()) so `prisma generate` works before a database is configured.
  datasource: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL ?? '' },
});
