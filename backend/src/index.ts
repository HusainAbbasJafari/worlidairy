import './env.js';
import { createApp } from './app.js';
import { db } from './db.js';

// Without these the server cannot sign anyone in or reach its data: stop at once with a clear message.
const missing = ['DATABASE_URL', 'JWT_SECRET'].filter((name) => !process.env[name]);
if (missing.length > 0) {
  console.error(`Missing settings: ${missing.join(', ')}. Set them in the host's environment (or backend/.env locally).`);
  process.exit(1);
}
for (const name of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'GOOGLE_CLIENT_IDS']) {
  if (!process.env[name]) console.warn(`${name} is not set: that feature is switched off.`);
}

const port = Number(process.env.PORT ?? 4000);
const server = createApp().listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

// The host stops the server with SIGTERM on every deploy: finish the requests under way, then close the database.
function shutDown(signal: string) {
  console.log(`${signal}: shutting down`);
  server.close(async () => {
    await db.$disconnect().catch(() => {});
    process.exit(0);
  });
  // Requests that never end (a stuck client) must not keep the old server alive.
  setTimeout(() => process.exit(0), 10_000).unref();
}
process.on('SIGTERM', () => shutDown('SIGTERM'));
process.on('SIGINT', () => shutDown('SIGINT'));
process.on('unhandledRejection', (reason) => console.error('Unhandled rejection:', reason));
