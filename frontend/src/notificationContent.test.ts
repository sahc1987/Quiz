import { describeNotification } from './notificationContent';
import type { AppNotification, NotificationType } from './types';

const make = (type: NotificationType, data: AppNotification['data'] = {}, quiz_id: number | null = 7): AppNotification => ({
  id: 1,
  type,
  quiz_id,
  data: { quizTitle: 'Capitals', ...data },
  read_at: null,
  created_at: '2026-09-28T12:00:00Z',
});

const due = '2026-10-02T23:00:00Z'; // Fri Oct 2, 5:00 PM in Mexico City
const tz = 'America/Mexico_City';

test.each<[NotificationType, AppNotification['data'], string, string, string | null]>([
  ['assigned', { dueAt: due }, 'New quiz assigned', 'Capitals — due Fri, Oct 2, 5:00 PM.', '/quizzes/7'],
  ['assigned', { dueAt: null }, 'New quiz assigned', 'Capitals is ready for you. No deadline.', '/quizzes/7'],
  ['due_soon', { dueAt: due }, 'Due soon', "Capitals is due Fri, Oct 2, 5:00 PM and you haven't taken it yet.", '/quizzes/7'],
  ['overdue', { dueAt: due }, 'Overdue', 'Capitals was due Fri, Oct 2, 5:00 PM. You can still take it.', '/quizzes/7'],
  ['due_changed', { dueAt: due }, 'Due date changed', 'Capitals is now due Fri, Oct 2, 5:00 PM.', '/quizzes/7'],
  ['due_changed', { dueAt: null }, 'Due date changed', 'Capitals no longer has a due date.', '/quizzes/7'],
  ['unassigned', {}, 'Quiz removed', 'Capitals is no longer assigned to you.', null],
  ['low_score', { score: 1, total: 4 }, 'Want another try?', 'You scored 25% on Capitals. A retake could lift your score.', '/quizzes/7'],
  ['admin_completed', { username: 'ana', score: 3, total: 4, late: false }, 'ana completed a quiz', 'Capitals: 3/4 (75%).', '/history'],
  ['admin_completed', { username: 'ana', score: 3, total: 4, late: true }, 'ana completed a quiz', 'Capitals: 3/4 (75%) — submitted after the due date.', '/history'],
  ['admin_overdue', { username: 'ana', dueAt: due }, 'ana missed a deadline', "Capitals was due Fri, Oct 2, 5:00 PM and hasn't been taken.", '/admin/quizzes/7/assign'],
])('%s %j', (type, data, title, body, link) => {
  const v = describeNotification(make(type, data), tz);
  expect(v.title).toBe(title);
  expect(v.body).toBe(body);
  expect(v.link).toBe(link);
  expect(v.icon).toBeTruthy();
});

test('a deleted quiz has no link', () => {
  const v = describeNotification(make('quiz_deleted', {}, null), tz);
  expect(v).toMatchObject({ title: 'Quiz deleted', body: 'Capitals was deleted by an admin.', link: null });
});

test('dates follow the given zone', () => {
  const tokyo = describeNotification(make('due_soon', { dueAt: due }), 'Asia/Tokyo');
  expect(tokyo.body).toContain('Sat, Oct 3, 8:00 AM');
});
