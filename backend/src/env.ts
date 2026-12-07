// Loads local settings. `.env.local` (written by the Neon CLI) wins over `.env`.
// Real environment variables, as set on the host, win over both.
import { config } from 'dotenv';

config({ path: ['.env.local', '.env'], quiet: true });
