// Creates the test database (if needed) and applies the schema once per run.
import { execFileSync } from 'node:child_process';
import { testDatabaseUrl } from './testDb.js';

export default function globalSetup() {
  execFileSync(process.execPath, ['src/setup-db.js'], {
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
    stdio: 'pipe',
  });
}
