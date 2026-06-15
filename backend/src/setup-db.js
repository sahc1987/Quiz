// Creates the target database (if missing) and applies schema.sql.
import pg from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DATABASE_URL } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const target = new URL(DATABASE_URL);
  const dbName = decodeURIComponent(target.pathname.slice(1));

  // Connect to the maintenance "postgres" database to create our DB if needed.
  const adminUrl = new URL(DATABASE_URL);
  adminUrl.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();

  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [dbName]
  );
  if (exists.rowCount === 0) {
    await admin.query(`CREATE DATABASE "${dbName}"`);
    console.log(`✓ Created database "${dbName}"`);
  } else {
    console.log(`• Database "${dbName}" already exists`);
  }
  await admin.end();

  // Apply schema to the target database.
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await client.query(schema);
  console.log('✓ Schema applied');
  await client.end();
}

main().catch((err) => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});
