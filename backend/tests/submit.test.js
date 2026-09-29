import { query } from '../src/db.js';
import {
  api,
  assign,
  bearer,
  closeDb,
  correctAnswers,
  createCast,
  createQuiz,
  optionIds,
  resetDb,
  start,
  submit,
} from './helpers.js';

let cast;
let quiz;
let ids;
beforeEach(async () => {
  await resetDb();
  cast = await createCast();
  quiz = await createQuiz(cast.admin.token);
  ids = optionIds(quiz);
  await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]);
});
afterAll(closeDb);

const [q1, q2] = [0, 1];

describe('grading', () => {
  test('all correct scores full marks and reveals the answer key', async () => {
    const res = await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
    expect(res.status).toBe(200);
    expect(res.body.score).toBe(2);
    expect(res.body.total).toBe(2);
    expect(res.body.results.every((r) => r.correct)).toBe(true);
    expect(res.body.results[1].correctOptionIds).toEqual([ids.Spain, ids.Italy].sort((a, b) => a - b));
  });

  test('multiple-answer questions are all-or-nothing', async () => {
    const qs = quiz.questions;
    const partial = await submit(cast.ana.token, quiz.id, { [qs[q1].id]: [ids.Paris], [qs[q2].id]: [ids.Spain] });
    expect(partial.body.score).toBe(1);
    expect(partial.body.results[1]).toMatchObject({ correct: false, selectedOptionIds: [ids.Spain] });

    const extra = await submit(cast.ana.token, quiz.id, {
      [qs[q1].id]: [ids.Paris],
      [qs[q2].id]: [ids.Spain, ids.Italy, ids.Peru],
    });
    expect(extra.body.score).toBe(1);
  });

  test('order of selected options and string keys do not matter', async () => {
    const qs = quiz.questions;
    const res = await submit(cast.ana.token, quiz.id, {
      [String(qs[q1].id)]: [String(ids.Paris)],
      [qs[q2].id]: [ids.Italy, ids.Spain],
    });
    expect(res.body.score).toBe(2);
  });

  test('unanswered questions count as wrong; a missing body scores zero', async () => {
    const res = await submit(cast.ana.token, quiz.id, {});
    expect(res.body.score).toBe(0);
    await start(cast.ana.token, quiz.id);
    const noBody = await api().post(`/api/quizzes/${quiz.id}/submit`).set(bearer(cast.ana.token));
    expect(noBody.status).toBe(200);
    expect(noBody.body.score).toBe(0);
  });

  test('each submission is stored as an attempt with its duration', async () => {
    await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
    await submit(cast.ana.token, quiz.id, {});
    const { rows } = await query('SELECT score, total, time_taken_seconds FROM attempts ORDER BY id');
    expect(rows.map((r) => [r.score, r.total])).toEqual([[2, 2], [0, 2]]);
    rows.forEach((r) => expect(r.time_taken_seconds).toBeGreaterThanOrEqual(0));
    // the session is consumed by the submit
    const { rows: sessions } = await query('SELECT 1 FROM quiz_sessions');
    expect(sessions).toHaveLength(0);
  });
});

describe('access', () => {
  test('learners cannot start or submit quizzes not assigned to them', async () => {
    expect((await start(cast.ben.token, quiz.id)).status).toBe(404);
    const res = await api().post(`/api/quizzes/${quiz.id}/submit`).set(bearer(cast.ben.token)).send({ answers: {} });
    expect(res.status).toBe(404);
  });

  test('admins can take any quiz', async () => {
    const res = await submit(cast.admin.token, quiz.id, correctAnswers(quiz));
    expect(res.body.score).toBe(2);
  });

  test('bad ids are 404', async () => {
    expect((await start(cast.ana.token, 'abc')).status).toBe(404);
    expect((await api().post('/api/quizzes/abc/submit').set(bearer(cast.ana.token))).status).toBe(404);
  });
});

describe('timed quizzes', () => {
  let timed;
  beforeEach(async () => {
    timed = await createQuiz(cast.admin.token, { title: 'Timed', time_limit_seconds: 60 });
    await assign(cast.admin.token, timed.id, [{ userId: cast.ana.user.id }]);
  });

  test('submitting without starting is rejected', async () => {
    const res = await api().post(`/api/quizzes/${timed.id}/submit`).set(bearer(cast.ana.token)).send({ answers: {} });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not started/);
  });

  test('within the limit is accepted', async () => {
    const res = await submit(cast.ana.token, timed.id, correctAnswers(timed));
    expect(res.status).toBe(200);
  });

  test('past the limit (plus 10s grace) is rejected', async () => {
    await start(cast.ana.token, timed.id);
    await query(
      `UPDATE quiz_sessions SET started_at = now() - interval '71 seconds' WHERE quiz_id = $1`,
      [timed.id]
    );
    const res = await api().post(`/api/quizzes/${timed.id}/submit`).set(bearer(cast.ana.token)).send({ answers: {} });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Time limit exceeded');
  });

  test('starting again resets the clock', async () => {
    await start(cast.ana.token, timed.id);
    await query(`UPDATE quiz_sessions SET started_at = now() - interval '5 minutes'`);
    const res = await submit(cast.ana.token, timed.id, {}); // submit() starts again first
    expect(res.status).toBe(200);
  });
});
