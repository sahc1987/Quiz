// Resolves the database the tests run against. It is always a separate
// "<name>_test" database so a test run can never touch development data.
import dotenv from 'dotenv';

export function testDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL) return assertTestDb(process.env.TEST_DATABASE_URL);
  const parsed = dotenv.config({ processEnv: {} }).parsed ?? {};
  const base = new URL(parsed.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/quizapp');
  const name = decodeURIComponent(base.pathname.slice(1));
  base.pathname = `/${name.endsWith('_test') ? name : `${name}_test`}`;
  return assertTestDb(base.toString());
}

function assertTestDb(url) {
  const name = decodeURIComponent(new URL(url).pathname.slice(1));
  if (!name.endsWith('_test')) {
    throw new Error(`Refusing to run tests against "${name}": the database name must end in _test`);
  }
  return url;
}
