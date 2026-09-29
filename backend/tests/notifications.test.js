import { query } from '../src/db.js';
import { runReminderSweep } from '../src/notifications.js';
import {
  api,
  assign,
  bearer,
  closeDb,
  correctAnswers,
  createCast,
  createQuiz,
  notificationsOf,
  resetDb,
  sampleQuiz,
  submit,
} from './helpers.js';

let cast;
let quiz;
beforeEach(async () => {
  await resetDb();
  cast = await createCast();
  quiz = await createQuiz(cast.admin.token);
});
afterAll(closeDb);

const types = async (token) => (await notificationsOf(token)).map((n) => n.type);
const hoursFromNow = (h) => new Date(Date.now() + h * 3600e3).toISOString();

describe('assignment events', () => {
  test('assigning notifies the learner with the quiz and due date', async () => {
    const due = hoursFromNow(72);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: due }]);
    const [n] = await notificationsOf(cast.ana.token);
    expect(n).toMatchObject({ type: 'assigned', quiz_id: quiz.id, read_at: null });
    expect(n.data.quizTitle).toBe('Capitals');
    expect(new Date(n.data.dueAt).toISOString()).toBe(due);
    expect(await types(cast.ben.token)).toEqual([]);
  });

  test('changing the due date notifies; re-saving the same one does not', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(72) }]);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(96) }]);
    const first = await types(cast.ana.token);
    expect(first).toEqual(['due_changed', 'assigned']);

    const [changed] = await notificationsOf(cast.ana.token);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: changed.data.dueAt }]);
    expect(await types(cast.ana.token)).toEqual(first);
  });

  test('removing a deadline is a due date change', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(72) }]);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: null }]);
    const [n] = await notificationsOf(cast.ana.token);
    expect(n.type).toBe('due_changed');
    expect(n.data.dueAt).toBeNull();
  });

  test('unassigning notifies the learner who was removed', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }, { userId: cast.ben.user.id }]);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ben.user.id }]);
    expect(await types(cast.ana.token)).toEqual(['unassigned', 'assigned']);
    expect(await types(cast.ben.token)).toEqual(['assigned']);
  });

  test('deleting a published quiz notifies its assignees', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]);
    await api().delete(`/api/quizzes/${quiz.id}`).set(bearer(cast.admin.token));
    const [n] = await notificationsOf(cast.ana.token);
    expect(n).toMatchObject({ type: 'quiz_deleted', quiz_id: null, data: { quizTitle: 'Capitals' } });
  });

  test('drafts are silent until published, then assignees are notified', async () => {
    const draft = await createQuiz(cast.admin.token, { title: 'Draft', is_published: false });
    await assign(cast.admin.token, draft.id, [{ userId: cast.ana.user.id }]);
    await assign(cast.admin.token, draft.id, []);
    await assign(cast.admin.token, draft.id, [{ userId: cast.ana.user.id }]);
    expect(await types(cast.ana.token)).toEqual([]);

    await api().put(`/api/quizzes/${draft.id}`).set(bearer(cast.admin.token)).send(sampleQuiz({ title: 'Draft', is_published: true }));
    expect(await types(cast.ana.token)).toEqual(['assigned']);

    // editing an already-published quiz does not re-notify
    await api().put(`/api/quizzes/${draft.id}`).set(bearer(cast.admin.token)).send(sampleQuiz({ title: 'Draft', is_published: true }));
    expect(await types(cast.ana.token)).toEqual(['assigned']);
  });

  test('deleting a draft notifies nobody', async () => {
    const draft = await createQuiz(cast.admin.token, { is_published: false });
    await assign(cast.admin.token, draft.id, [{ userId: cast.ana.user.id }]);
    await api().delete(`/api/quizzes/${draft.id}`).set(bearer(cast.admin.token));
    expect(await types(cast.ana.token)).toEqual([]);
  });
});

describe('submission events', () => {
  beforeEach(() => assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]));

  test('a score under 50% nudges a retake; admins hear about every completion', async () => {
    await submit(cast.ana.token, quiz.id, {});
    expect(await types(cast.ana.token)).toEqual(['low_score', 'assigned']);
    const [done] = await notificationsOf(cast.admin.token);
    expect(done).toMatchObject({
      type: 'admin_completed',
      data: { quizTitle: 'Capitals', username: 'ana', score: 0, total: 2, late: false },
    });
  });

  test('50% or more gets no nudge', async () => {
    await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
    expect(await types(cast.ana.token)).not.toContain('low_score');
  });

  test('submitting marks that quiz’s pending reminders as read', async () => {
    await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
    const [assigned] = await notificationsOf(cast.ana.token);
    expect(assigned.type).toBe('assigned');
    expect(assigned.read_at).not.toBeNull();
  });

  test('late submissions are flagged for the admin', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(-1) }]);
    await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
    const [done] = await notificationsOf(cast.admin.token);
    expect(done.data.late).toBe(true);
  });

  test('admins taking a quiz create no notifications', async () => {
    await submit(cast.admin.token, quiz.id, {});
    expect(await types(cast.admin.token)).toEqual([]);
  });
});

describe('reminder sweep', () => {
  test('due within 24h and not taken -> one due_soon, however often it runs', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(5) }]);
    await runReminderSweep();
    await runReminderSweep();
    expect((await types(cast.ana.token)).filter((t) => t === 'due_soon')).toHaveLength(1);
  });

  test('due later than 24h -> nothing yet', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(30) }]);
    await runReminderSweep();
    expect(await types(cast.ana.token)).toEqual(['assigned']);
  });

  test('past due and not taken -> one overdue for the learner, one admin_overdue per admin', async () => {
    const other = await api()
      .post('/api/users')
      .set(bearer(cast.admin.token))
      .send({ username: 'admin2', password: 'secret123', role: 'admin' });
    const admin2 = (await api().post('/api/auth/login').send({ username: 'admin2', password: 'secret123' })).body.token;
    expect(other.status).toBe(201);

    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(-2) }]);
    await runReminderSweep();
    await runReminderSweep();
    expect((await types(cast.ana.token)).filter((t) => t === 'overdue')).toHaveLength(1);
    for (const token of [cast.admin.token, admin2]) {
      const list = await notificationsOf(token);
      expect(list.filter((n) => n.type === 'admin_overdue')).toHaveLength(1);
      expect(list[0].data).toMatchObject({ username: 'ana', quizTitle: 'Capitals' });
    }
  });

  test('taking the quiz since it was assigned stops reminders', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(-2) }]);
    await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
    await runReminderSweep();
    expect(await types(cast.ana.token)).not.toContain('overdue');
  });

  test('an attempt from before the assignment does not count', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]);
    await submit(cast.ana.token, quiz.id, correctAnswers(quiz));
    await query(`UPDATE attempts SET created_at = now() - interval '1 day'`);
    await assign(cast.admin.token, quiz.id, []);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(-1) }]);
    await runReminderSweep();
    expect(await types(cast.ana.token)).toContain('overdue');
  });

  test('moving the deadline allows a fresh reminder', async () => {
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(5) }]);
    await runReminderSweep();
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(6) }]);
    await runReminderSweep();
    expect((await types(cast.ana.token)).filter((t) => t === 'due_soon')).toHaveLength(2);
  });

  test('drafts and admins as assignees are skipped', async () => {
    const draft = await createQuiz(cast.admin.token, { is_published: false });
    await assign(cast.admin.token, draft.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(-1) }]);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.admin.user.id, dueAt: hoursFromNow(-1) }]);
    await runReminderSweep();
    expect(await types(cast.ana.token)).toEqual([]);
    expect(await types(cast.admin.token)).not.toContain('admin_overdue');
  });
});

describe('notification endpoints', () => {
  beforeEach(async () => {
    // 3 notifications for ana: assigned, due_changed, unassigned
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id }]);
    await assign(cast.admin.token, quiz.id, [{ userId: cast.ana.user.id, dueAt: hoursFromNow(48) }]);
    await assign(cast.admin.token, quiz.id, []);
  });

  test('lists newest first with the unread count', async () => {
    const res = await api().get('/api/notifications').set(bearer(cast.ana.token));
    expect(res.body.notifications.map((n) => n.type)).toEqual(['unassigned', 'due_changed', 'assigned']);
    expect(res.body.unreadCount).toBe(3);
    expect(res.body.hasMore).toBe(false);
  });

  test('pages with limit and before', async () => {
    const page1 = await api().get('/api/notifications?limit=2').set(bearer(cast.ana.token));
    expect(page1.body.notifications).toHaveLength(2);
    expect(page1.body.hasMore).toBe(true);
    const last = page1.body.notifications[1].id;
    const page2 = await api().get(`/api/notifications?limit=2&before=${last}`).set(bearer(cast.ana.token));
    expect(page2.body.notifications.map((n) => n.type)).toEqual(['assigned']);
    expect(page2.body.hasMore).toBe(false);
  });

  test('clamps the limit to 1..50', async () => {
    const big = await api().get('/api/notifications?limit=500').set(bearer(cast.ana.token));
    expect(big.status).toBe(200);
    const zero = await api().get('/api/notifications?limit=0').set(bearer(cast.ana.token));
    expect(zero.body.notifications.length).toBeGreaterThan(0);
  });

  test('mark one read, filter unread, mark all read', async () => {
    const [first] = await notificationsOf(cast.ana.token);
    await api().post(`/api/notifications/${first.id}/read`).set(bearer(cast.ana.token)).expect(200);
    const unread = await api().get('/api/notifications?unread=1').set(bearer(cast.ana.token));
    expect(unread.body.notifications).toHaveLength(2);
    expect(unread.body.unreadCount).toBe(2);

    // marking again keeps the original read time
    const before = (await notificationsOf(cast.ana.token))[0].read_at;
    await api().post(`/api/notifications/${first.id}/read`).set(bearer(cast.ana.token));
    expect((await notificationsOf(cast.ana.token))[0].read_at).toBe(before);

    await api().post('/api/notifications/read-all').set(bearer(cast.ana.token)).expect(200);
    expect((await api().get('/api/notifications').set(bearer(cast.ana.token))).body.unreadCount).toBe(0);
  });

  test('dismiss deletes it', async () => {
    const [first] = await notificationsOf(cast.ana.token);
    await api().delete(`/api/notifications/${first.id}`).set(bearer(cast.ana.token)).expect(200);
    expect((await notificationsOf(cast.ana.token)).map((n) => n.id)).not.toContain(first.id);
  });

  test("users can't read or dismiss other people's notifications", async () => {
    const [first] = await notificationsOf(cast.ana.token);
    expect((await api().post(`/api/notifications/${first.id}/read`).set(bearer(cast.ben.token))).status).toBe(404);
    expect((await api().delete(`/api/notifications/${first.id}`).set(bearer(cast.ben.token))).status).toBe(404);
    expect((await api().get('/api/notifications').set(bearer(cast.ben.token))).body.notifications).toEqual([]);
    expect((await notificationsOf(cast.ana.token))[0].read_at).toBeNull();
  });

  test('bad ids are 404 and login is required', async () => {
    expect((await api().post('/api/notifications/abc/read').set(bearer(cast.ana.token))).status).toBe(404);
    expect((await api().delete('/api/notifications/999').set(bearer(cast.ana.token))).status).toBe(404);
    expect((await api().get('/api/notifications')).status).toBe(401);
  });
});
