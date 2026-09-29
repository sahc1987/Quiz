// Creating notifications, plus the scheduled sweep for due-date reminders.
//
// Types (the client turns type + data into text):
//   learner: assigned, due_soon, overdue, due_changed, unassigned, quiz_deleted, low_score
//   admin:   admin_completed, admin_overdue
import { query } from './db.js';

const SWEEP_EVERY_MS = 60_000;
const DUE_SOON_WINDOW = '24 hours';

/**
 * Insert one notification per user. `db` is a pg client (inside a
 * transaction) or anything with the same query() signature.
 */
export async function notify(db, userIds, type, { quizId = null, data = {}, dedupeKey = null } = {}) {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return;
  await db.query(
    `INSERT INTO notifications (user_id, type, quiz_id, data, dedupe_key)
     SELECT uid, $2, $3, $4, $5 FROM unnest($1::int[]) AS uid
     ON CONFLICT (user_id, dedupe_key) DO NOTHING`,
    [ids, type, quizId, JSON.stringify(data), dedupeKey]
  );
}

export async function notifyAdmins(db, type, opts) {
  const { rows } = await db.query(`SELECT id FROM users WHERE role = 'admin'`);
  await notify(db, rows.map((r) => r.id), type, opts);
}

// An assignment is "not taken" when the learner has no attempt since it was assigned.
const NOT_TAKEN = `NOT EXISTS (
  SELECT 1 FROM attempts a
  WHERE a.quiz_id = qa.quiz_id AND a.user_id = qa.user_id AND a.created_at >= qa.assigned_at
)`;
// Keyed on the due date, so moving a deadline allows a fresh reminder.
const DUE_EPOCH = `extract(epoch FROM qa.due_at)::bigint`;

/** Send any due-soon / overdue reminders that haven't been sent yet. */
export async function runReminderSweep() {
  // Learner: due within the next 24h and not taken.
  await query(
    `INSERT INTO notifications (user_id, type, quiz_id, data, dedupe_key)
     SELECT qa.user_id, 'due_soon', q.id,
            jsonb_build_object('quizTitle', q.title, 'dueAt', qa.due_at),
            'due_soon:' || q.id || ':' || ${DUE_EPOCH}
     FROM quiz_assignments qa
     JOIN quizzes q ON q.id = qa.quiz_id
     WHERE q.is_published
       AND qa.due_at > now() AND qa.due_at <= now() + interval '${DUE_SOON_WINDOW}'
       AND ${NOT_TAKEN}
     ON CONFLICT (user_id, dedupe_key) DO NOTHING`
  );

  // Learner: deadline passed and not taken.
  await query(
    `INSERT INTO notifications (user_id, type, quiz_id, data, dedupe_key)
     SELECT qa.user_id, 'overdue', q.id,
            jsonb_build_object('quizTitle', q.title, 'dueAt', qa.due_at),
            'overdue:' || q.id || ':' || ${DUE_EPOCH}
     FROM quiz_assignments qa
     JOIN quizzes q ON q.id = qa.quiz_id
     WHERE q.is_published AND qa.due_at <= now() AND ${NOT_TAKEN}
     ON CONFLICT (user_id, dedupe_key) DO NOTHING`
  );

  // Every admin: one notice per learner per missed deadline.
  await query(
    `INSERT INTO notifications (user_id, type, quiz_id, data, dedupe_key)
     SELECT ad.id, 'admin_overdue', q.id,
            jsonb_build_object('quizTitle', q.title, 'dueAt', qa.due_at,
                               'username', u.username, 'userId', u.id),
            'admin_overdue:' || q.id || ':' || u.id || ':' || ${DUE_EPOCH}
     FROM quiz_assignments qa
     JOIN quizzes q ON q.id = qa.quiz_id
     JOIN users u ON u.id = qa.user_id
     CROSS JOIN users ad
     WHERE ad.role = 'admin' AND u.role <> 'admin'
       AND q.is_published AND qa.due_at <= now() AND ${NOT_TAKEN}
     ON CONFLICT (user_id, dedupe_key) DO NOTHING`
  );
}

export function startReminderScheduler() {
  const run = () =>
    runReminderSweep().catch((err) => console.error('Reminder sweep failed:', err.message));
  run();
  return setInterval(run, SWEEP_EVERY_MS);
}
