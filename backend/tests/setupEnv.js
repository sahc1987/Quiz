// Runs in every test worker before any app module is imported.
import { testDatabaseUrl } from './testDb.js';

process.env.DATABASE_URL = testDatabaseUrl();
process.env.JWT_SECRET = 'test-secret';
process.env.NODE_ENV = 'test';
