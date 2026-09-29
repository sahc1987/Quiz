import { Router } from 'express';
import { query } from '../db.js';
import { authRequired } from '../auth.js';
import { asyncHandler, parseIntId } from '../utils.js';

const router = Router();
router.use(authRequired);

// GET /api/notifications?limit=20&before=<id>&unread=1
// Newest first; `before` pages backwards by id. Always returns the unread count.
router.get('/', asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 50);
  const before = parseIntId(req.query.before);
  const unreadOnly = req.query.unread === '1';

  const params = [req.user.id, limit + 1];
  let where = 'user_id = $1';
  if (!Number.isNaN(before)) {
    params.push(before);
    where += ` AND id < $${params.length}`;
  }
  if (unreadOnly) where += ' AND read_at IS NULL';

  const [{ rows }, { rows: count }] = await Promise.all([
    query(
      `SELECT id, type, quiz_id, data, read_at, created_at
       FROM notifications WHERE ${where}
       ORDER BY id DESC LIMIT $2`,
      params
    ),
    query(
      'SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND read_at IS NULL',
      [req.user.id]
    ),
  ]);
  res.json({
    notifications: rows.slice(0, limit),
    hasMore: rows.length > limit,
    unreadCount: count[0].n,
  });
}));

// POST /api/notifications/read-all
router.post('/read-all', asyncHandler(async (req, res) => {
  await query(
    'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
    [req.user.id]
  );
  res.json({ ok: true });
}));

// POST /api/notifications/:id/read
router.post('/:id/read', asyncHandler(async (req, res) => {
  const id = parseIntId(req.params.id);
  if (Number.isNaN(id)) return res.status(404).json({ error: 'Notification not found' });
  const { rowCount } = await query(
    `UPDATE notifications SET read_at = COALESCE(read_at, now())
     WHERE id = $1 AND user_id = $2`,
    [id, req.user.id]
  );
  if (rowCount === 0) return res.status(404).json({ error: 'Notification not found' });
  res.json({ ok: true });
}));

// DELETE /api/notifications/:id — dismiss
router.delete('/:id', asyncHandler(async (req, res) => {
  const id = parseIntId(req.params.id);
  if (Number.isNaN(id)) return res.status(404).json({ error: 'Notification not found' });
  const { rowCount } = await query(
    'DELETE FROM notifications WHERE id = $1 AND user_id = $2',
    [id, req.user.id]
  );
  if (rowCount === 0) return res.status(404).json({ error: 'Notification not found' });
  res.json({ ok: true });
}));

export default router;
