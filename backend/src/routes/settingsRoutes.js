import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { authRequired, adminOnly } from '../auth.js';
import { asyncHandler } from '../utils.js';

const router = Router();

const DEFAULT_APP_NAME = 'QuizApp';
const MAX_APP_NAME = 40;

function isValidTimeZone(tz) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

async function readSettings() {
  const { rows } = await query(
    `SELECT key, value FROM app_settings WHERE key IN ('app_name', 'time_zone')`
  );
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    appName: map.app_name || DEFAULT_APP_NAME,
    // null = no app-wide zone set; clients fall back to the viewer's local zone.
    timeZone: map.time_zone || null,
  };
}

// GET /api/settings — public, the login page needs the app name.
router.get('/', asyncHandler(async (_req, res) => {
  res.json({ settings: await readSettings() });
}));

// PUT /api/settings  (admin) { appName?, timeZone? }
// timeZone: an IANA zone like "America/Mexico_City", or null to clear it.
router.put('/', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const { appName, timeZone } = req.body || {};
  const updates = [];

  if (appName !== undefined) {
    const name = typeof appName === 'string' ? appName.trim() : '';
    if (!name) return res.status(400).json({ error: 'App name is required' });
    if (name.length > MAX_APP_NAME) {
      return res.status(400).json({ error: `App name must be ${MAX_APP_NAME} characters or fewer` });
    }
    updates.push(['app_name', name]);
  }

  if (timeZone !== undefined) {
    if (timeZone !== null && (typeof timeZone !== 'string' || !isValidTimeZone(timeZone))) {
      return res.status(400).json({ error: 'Unknown time zone' });
    }
    updates.push(['time_zone', timeZone]);
  }

  await withTransaction(async (client) => {
    for (const [key, value] of updates) {
      if (value === null) {
        await client.query('DELETE FROM app_settings WHERE key = $1', [key]);
      } else {
        await client.query(
          `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, now())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
          [key, value]
        );
      }
    }
  });
  res.json({ settings: await readSettings() });
}));

export default router;
