import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { authRequired, adminOnly } from '../auth.js';
import { asyncHandler, parseIntId } from '../utils.js';

const router = Router();

// GET /api/users  (admin) — list users to assign quizzes to
router.get('/', authRequired, adminOnly, asyncHandler(async (_req, res) => {
  const { rows } = await query(
    `SELECT id, username, email, role
     FROM users
     ORDER BY role DESC, username ASC`
  );
  res.json({ users: rows });
}));

// POST /api/users  (admin) — create a new user or admin account
router.post('/', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const { username, email, password, role } = req.body || {};
  if (!username?.trim() || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'password must be at least 6 characters' });
  }
  const safeRole = role === 'admin' ? 'admin' : 'user';
  try {
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, role`,
      [username.trim(), email || null, hash, safeRole]
    );
    res.status(201).json({ user: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'username or email already taken' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to create user' });
  }
}));

// PUT /api/users/:id  (admin) — update an existing user
router.put('/:id', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const id = parseIntId(req.params.id);
  if (Number.isNaN(id)) return res.status(404).json({ error: 'User not found' });

  const { username, email, password, role } = req.body || {};

  if (!username?.trim()) {
    return res.status(400).json({ error: 'username is required' });
  }

  const safeRole = role === 'admin' ? 'admin' : 'user';

  try {
    let rows;
    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ error: 'password must be at least 6 characters' });
      }
      const hash = await bcrypt.hash(password, 10);
      ({ rows } = await query(
        `UPDATE users SET username=$1, email=$2, role=$3, password_hash=$4
         WHERE id=$5 RETURNING id, username, email, role`,
        [username.trim(), email || null, safeRole, hash, id]
      ));
    } else {
      ({ rows } = await query(
        `UPDATE users SET username=$1, email=$2, role=$3
         WHERE id=$4 RETURNING id, username, email, role`,
        [username.trim(), email || null, safeRole, id]
      ));
    }

    if (!rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ user: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'username or email already taken' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to update user' });
  }
}));

export default router;
