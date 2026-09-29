import dotenv from 'dotenv';
import { pool } from './db.js';
import { createApp } from './app.js';
import { startReminderScheduler } from './notifications.js';

dotenv.config();

const PORT = process.env.PORT || 4000;
const app = createApp();

async function start() {
  try {
    await pool.query('SELECT 1');
    console.log('✓ Connected to PostgreSQL');
  } catch (err) {
    console.error('✗ Could not connect to PostgreSQL:', err.message);
    console.error('  Did you run `npm run db:setup`? Check DATABASE_URL in .env');
    process.exit(1);
  }
  app.listen(PORT, () => {
    console.log(`✓ API listening on http://localhost:${PORT}`);
  });
  // Due-soon / overdue reminders, checked every minute.
  startReminderScheduler();
}

start();
