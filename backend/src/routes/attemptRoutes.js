import { Router } from 'express';
import { query } from '../db.js';
import { authRequired, adminOnly } from '../auth.js';
import { asyncHandler } from '../utils.js';

const router = Router();

// GET /api/attempts/me — current user's quiz history
router.get('/me', authRequired, asyncHandler(async (req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.quiz_id, q.title AS quiz_title, q.topic AS quiz_topic,
            a.score, a.total, a.time_taken_seconds, a.created_at
     FROM attempts a
     JOIN quizzes q ON q.id = a.quiz_id
     WHERE a.user_id = $1
     ORDER BY a.created_at DESC`,
    [req.user.id]
  );
  res.json({ attempts: rows });
}));

// GET /api/attempts — all attempts (admin only)
router.get('/', authRequired, adminOnly, asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT a.id, a.quiz_id, q.title AS quiz_title, q.topic AS quiz_topic,
            a.user_id, u.username, a.score, a.total, a.created_at
     FROM attempts a
     JOIN quizzes q ON q.id = a.quiz_id
     JOIN users u ON u.id = a.user_id
     ORDER BY a.created_at DESC`
  );
  res.json({ attempts: rows });
}));

export default router;
