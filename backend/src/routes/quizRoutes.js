import { Router } from 'express';
import { query, withTransaction } from '../db.js';
import { authRequired, adminOnly } from '../auth.js';
import { asyncHandler, parseIntId } from '../utils.js';

const router = Router();

/** Load a full quiz (questions + options). If includeAnswers is false,
 *  the is_correct flag is stripped so users can't see the answer key. */
async function loadQuiz(quizId, includeAnswers) {
  const { rows: quizzes } = await query(
    `SELECT id, title, description, topic, time_limit_seconds,
            is_published, created_by, created_at
     FROM quizzes WHERE id = $1`,
    [quizId]
  );
  const quiz = quizzes[0];
  if (!quiz) return null;

  const { rows: questions } = await query(
    `SELECT id, text, position FROM questions
     WHERE quiz_id = $1 ORDER BY position, id`,
    [quizId]
  );
  const { rows: options } = await query(
    `SELECT o.id, o.question_id, o.text, o.is_correct, o.position
     FROM options o
     JOIN questions q ON q.id = o.question_id
     WHERE q.quiz_id = $1 ORDER BY o.position, o.id`,
    [quizId]
  );

  quiz.questions = questions.map((q) => ({
    ...q,
    options: options
      .filter((o) => o.question_id === q.id)
      .map((o) =>
        includeAnswers
          ? { id: o.id, text: o.text, is_correct: o.is_correct, position: o.position }
          : { id: o.id, text: o.text, position: o.position }
      ),
  }));
  return quiz;
}

/** True if the quiz is published AND assigned to this user. */
async function isAvailableToUser(quizId, userId) {
  const { rows } = await query(
    `SELECT 1 FROM quizzes q
     JOIN quiz_assignments qa ON qa.quiz_id = q.id
     WHERE q.id = $1 AND qa.user_id = $2 AND q.is_published = true`,
    [quizId, userId]
  );
  return rows.length > 0;
}

// GET /api/quizzes  — admins see all (with assignee counts);
// users see only quizzes that are published AND assigned to them.
router.get('/', authRequired, asyncHandler(async (req, res) => {
  const isAdmin = req.user.role === 'admin';
  if (isAdmin) {
    const { rows } = await query(
      `SELECT q.id, q.title, q.description, q.topic, q.time_limit_seconds,
              q.is_published, q.created_at,
              COUNT(DISTINCT qs.id)::int AS question_count,
              COUNT(DISTINCT qa.user_id)::int AS assignee_count
       FROM quizzes q
       LEFT JOIN questions qs ON qs.quiz_id = q.id
       LEFT JOIN quiz_assignments qa ON qa.quiz_id = q.id
       GROUP BY q.id
       ORDER BY q.topic ASC, q.created_at DESC`
    );
    return res.json({ quizzes: rows });
  }
  const { rows } = await query(
    `SELECT q.id, q.title, q.description, q.topic, q.time_limit_seconds,
            q.is_published, q.created_at,
            COUNT(qs.id)::int AS question_count
     FROM quizzes q
     JOIN quiz_assignments qa ON qa.quiz_id = q.id AND qa.user_id = $1
     LEFT JOIN questions qs ON qs.quiz_id = q.id
     WHERE q.is_published = true
     GROUP BY q.id
     ORDER BY q.topic ASC, q.created_at DESC`,
    [req.user.id]
  );
  res.json({ quizzes: rows });
}));

// GET /api/quizzes/:id  — full quiz (admins get the answer key)
router.get('/:id', authRequired, asyncHandler(async (req, res) => {
  const quizId = parseIntId(req.params.id);
  if (Number.isNaN(quizId)) return res.status(404).json({ error: 'Quiz not found' });

  const isAdmin = req.user.role === 'admin';
  if (!isAdmin && !(await isAvailableToUser(quizId, req.user.id))) {
    return res.status(404).json({ error: 'Quiz not found' });
  }
  const quiz = await loadQuiz(quizId, isAdmin);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found' });
  res.json({ quiz });
}));

/** Normalise a topic: trimmed, falls back to "General". */
function topicOrDefault(topic) {
  const t = (topic || '').trim();
  return t || 'General';
}

/** Clamp a time limit to a non-negative integer number of seconds (0 = none). */
function sanitizeTimeLimit(value) {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Validate the questions array shared by create/update. */
function validateQuestions(questions) {
  if (!Array.isArray(questions) || questions.length === 0) {
    return 'At least one question is required';
  }
  for (const q of questions) {
    if (!q.text || !q.text.trim()) return 'Every question needs text';
    if (!Array.isArray(q.options) || q.options.length < 2) {
      return 'Every question needs at least 2 options';
    }
    if (!q.options.some((o) => o.is_correct)) {
      return `Question "${q.text}" needs at least one correct option`;
    }
    if (q.options.some((o) => !o.text || !o.text.trim())) {
      return 'Every option needs text';
    }
  }
  return null;
}

/** Insert questions + options for a quiz inside an existing client/tx. */
async function insertQuestions(client, quizId, questions) {
  for (let qi = 0; qi < questions.length; qi++) {
    const q = questions[qi];
    const { rows } = await client.query(
      `INSERT INTO questions (quiz_id, text, position)
       VALUES ($1, $2, $3) RETURNING id`,
      [quizId, q.text.trim(), qi]
    );
    const questionId = rows[0].id;
    for (let oi = 0; oi < q.options.length; oi++) {
      const o = q.options[oi];
      await client.query(
        `INSERT INTO options (question_id, text, is_correct, position)
         VALUES ($1, $2, $3, $4)`,
        [questionId, o.text.trim(), !!o.is_correct, oi]
      );
    }
  }
}

// POST /api/quizzes  (admin) — create quiz with nested questions/options
router.post('/', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const { title, description, topic, time_limit_seconds, is_published = true, questions } =
    req.body || {};
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }
  const problem = validateQuestions(questions);
  if (problem) return res.status(400).json({ error: problem });

  try {
    const quizId = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO quizzes (title, description, topic, time_limit_seconds, is_published, created_by)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          title.trim(),
          description || null,
          topicOrDefault(topic),
          sanitizeTimeLimit(time_limit_seconds),
          !!is_published,
          req.user.id,
        ]
      );
      const id = rows[0].id;
      await insertQuestions(client, id, questions);
      return id;
    });
    const quiz = await loadQuiz(quizId, true);
    res.status(201).json({ quiz });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create quiz' });
  }
}));

// PUT /api/quizzes/:id  (admin) — replace quiz contents
router.put('/:id', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const quizId = parseIntId(req.params.id);
  if (Number.isNaN(quizId)) return res.status(404).json({ error: 'Quiz not found' });

  const { title, description, topic, time_limit_seconds, is_published = true, questions } =
    req.body || {};
  if (!title || !title.trim()) {
    return res.status(400).json({ error: 'title is required' });
  }
  const problem = validateQuestions(questions);
  if (problem) return res.status(400).json({ error: problem });

  try {
    const updated = await withTransaction(async (client) => {
      const { rowCount } = await client.query(
        `UPDATE quizzes
         SET title = $1, description = $2, topic = $3, time_limit_seconds = $4, is_published = $5
         WHERE id = $6`,
        [
          title.trim(),
          description || null,
          topicOrDefault(topic),
          sanitizeTimeLimit(time_limit_seconds),
          !!is_published,
          quizId,
        ]
      );
      if (rowCount === 0) return false;
      // Simplest correct approach: drop and re-insert questions (cascades options).
      await client.query('DELETE FROM questions WHERE quiz_id = $1', [quizId]);
      await insertQuestions(client, quizId, questions);
      return true;
    });
    if (!updated) return res.status(404).json({ error: 'Quiz not found' });
    const quiz = await loadQuiz(quizId, true);
    res.json({ quiz });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update quiz' });
  }
}));

// DELETE /api/quizzes/:id  (admin)
router.delete('/:id', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const quizId = parseIntId(req.params.id);
  if (Number.isNaN(quizId)) return res.status(404).json({ error: 'Quiz not found' });
  const { rowCount } = await query('DELETE FROM quizzes WHERE id = $1', [quizId]);
  if (rowCount === 0) return res.status(404).json({ error: 'Quiz not found' });
  res.json({ ok: true });
}));

// POST /api/quizzes/:id/start  — records the moment the user begins the quiz.
// Must be called before submit so the backend can enforce the time limit and
// store accurate time_taken_seconds. Idempotent: retaking resets the clock.
router.post('/:id/start', authRequired, asyncHandler(async (req, res) => {
  const quizId = parseIntId(req.params.id);
  if (Number.isNaN(quizId)) return res.status(404).json({ error: 'Quiz not found' });

  if (req.user.role !== 'admin' && !(await isAvailableToUser(quizId, req.user.id))) {
    return res.status(404).json({ error: 'Quiz not found' });
  }

  const { rows } = await query(
    `INSERT INTO quiz_sessions (quiz_id, user_id, started_at)
     VALUES ($1, $2, now())
     ON CONFLICT (quiz_id, user_id) DO UPDATE SET started_at = now()
     RETURNING started_at`,
    [quizId, req.user.id]
  );
  res.json({ started_at: rows[0].started_at });
}));

// POST /api/quizzes/:id/submit  { answers: { [questionId]: number[] } }
// A question is correct only if the selected option set EXACTLY matches the
// set of correct options (supports multiple correct answers per question).
router.post('/:id/submit', authRequired, asyncHandler(async (req, res) => {
  const quizId = parseIntId(req.params.id);
  if (Number.isNaN(quizId)) return res.status(404).json({ error: 'Quiz not found' });

  const answers =
    req.body &&
    typeof req.body.answers === 'object' &&
    !Array.isArray(req.body.answers)
      ? req.body.answers
      : {};

  // Non-admins can only submit quizzes assigned to them.
  if (
    req.user.role !== 'admin' &&
    !(await isAvailableToUser(quizId, req.user.id))
  ) {
    return res.status(404).json({ error: 'Quiz not found' });
  }

  const quiz = await loadQuiz(quizId, true);
  if (!quiz) return res.status(404).json({ error: 'Quiz not found' });

  // Look up the session to enforce the time limit and record time_taken_seconds.
  const { rows: sessions } = await query(
    'SELECT started_at FROM quiz_sessions WHERE quiz_id = $1 AND user_id = $2',
    [quizId, req.user.id]
  );

  if (quiz.time_limit_seconds > 0) {
    if (sessions.length === 0) {
      return res.status(400).json({ error: 'Quiz session not started — call /start first' });
    }
    const elapsedMs = Date.now() - new Date(sessions[0].started_at).getTime();
    const gracePeriodMs = 10_000; // 10 s for network latency and processing
    if (elapsedMs > quiz.time_limit_seconds * 1000 + gracePeriodMs) {
      return res.status(400).json({ error: 'Time limit exceeded' });
    }
  }

  const timeTakenSeconds = sessions.length > 0
    ? Math.round((Date.now() - new Date(sessions[0].started_at).getTime()) / 1000)
    : null;

  let score = 0;
  const results = quiz.questions.map((q) => {
    const numericSort = (a, b) => a - b;
    const correctIds = q.options.filter((o) => o.is_correct).map((o) => o.id).sort(numericSort);
    const selected = (answers[q.id] || answers[String(q.id)] || [])
      .map(Number)
      .sort(numericSort);
    const isCorrect =
      correctIds.length === selected.length &&
      correctIds.every((id, i) => id === selected[i]);
    if (isCorrect) score++;
    return {
      questionId: q.id,
      correct: isCorrect,
      correctOptionIds: correctIds,
      selectedOptionIds: selected,
    };
  });
  const total = quiz.questions.length;

  await query(
    `INSERT INTO attempts (quiz_id, user_id, score, total, time_taken_seconds)
     VALUES ($1, $2, $3, $4, $5)`,
    [quizId, req.user.id, score, total, timeTakenSeconds]
  );

  // Session is consumed — clean it up so a retake gets a fresh clock.
  await query(
    'DELETE FROM quiz_sessions WHERE quiz_id = $1 AND user_id = $2',
    [quizId, req.user.id]
  );

  res.json({ score, total, results });
}));

// GET /api/quizzes/:id/assignments  (admin) — user ids assigned to this quiz
router.get('/:id/assignments', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const quizId = parseIntId(req.params.id);
  if (Number.isNaN(quizId)) return res.status(404).json({ error: 'Quiz not found' });
  const { rows } = await query(
    'SELECT user_id FROM quiz_assignments WHERE quiz_id = $1',
    [quizId]
  );
  res.json({ userIds: rows.map((r) => r.user_id) });
}));

// PUT /api/quizzes/:id/assignments  (admin)  { userIds: number[] }
// Replaces the full set of users this quiz is assigned to.
router.put('/:id/assignments', authRequired, adminOnly, asyncHandler(async (req, res) => {
  const quizId = parseIntId(req.params.id);
  if (Number.isNaN(quizId)) return res.status(404).json({ error: 'Quiz not found' });

  const userIds = Array.isArray(req.body?.userIds)
    ? [...new Set(req.body.userIds.map(Number).filter((n) => Number.isInteger(n)))]
    : [];

  const { rows: exists } = await query('SELECT 1 FROM quizzes WHERE id = $1', [quizId]);
  if (exists.length === 0) return res.status(404).json({ error: 'Quiz not found' });

  await withTransaction(async (client) => {
    await client.query('DELETE FROM quiz_assignments WHERE quiz_id = $1', [quizId]);
    for (const userId of userIds) {
      await client.query(
        `INSERT INTO quiz_assignments (quiz_id, user_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [quizId, userId]
      );
    }
  });
  res.json({ userIds });
}));

export default router;
