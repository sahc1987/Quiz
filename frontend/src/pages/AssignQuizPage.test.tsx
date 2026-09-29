import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AssignQuizPage from './AssignQuizPage';
import { mockApi } from '../test/mockApi';
import { adminUser, renderWithProviders, signedIn } from '../test/utils';
import type { AdminUser } from '../types';

const users: AdminUser[] = [
  { id: 2, username: 'ana', email: 'ana@example.com', role: 'user' },
  { id: 3, username: 'ben', email: null, role: 'user' },
  { id: 4, username: 'cy', email: null, role: 'user' },
];

function setup({ published = true, zone = 'America/Mexico_City' } = {}) {
  const api = mockApi({
    'GET /api/quizzes/9': { quiz: { id: 9, title: 'Capitals', is_published: published, questions: [] } },
    'GET /api/users': { users },
    // ana already has a deadline: 2026-10-02 23:00 UTC = 5:00 PM in Mexico City
    'GET /api/quizzes/9/assignments': { assignments: [{ userId: 2, dueAt: '2026-10-02T23:00:00.000Z' }] },
    'PUT /api/quizzes/9/assignments': (c: { body: unknown }) => c.body,
  });
  const view = renderWithProviders(<AssignQuizPage />, {
    route: '/admin/quizzes/9/assign',
    path: '/admin/quizzes/:id/assign',
    state: signedIn(adminUser, { settings: { appName: 'QuizApp', timeZone: zone, loaded: true } }),
  });
  return { api, ...view };
}

const row = (name: string) => within(screen.getByText(name, { selector: 'span.truncate' }).closest('div.rounded-lg') as HTMLElement);

test('loads existing assignments with due dates in the app time zone', async () => {
  setup();
  expect(await screen.findByText('Capitals')).toBeInTheDocument();
  expect(screen.getByText('1 of 3 selected')).toBeInTheDocument();
  expect(row('ana').getByRole('checkbox')).toBeChecked();
  expect(row('ana').getByLabelText('Due date for ana')).toHaveValue('2026-10-02T17:00');
  expect(row('ben').queryByLabelText('Due date for ben')).not.toBeInTheDocument();
  expect(screen.getByText(/Times are in America\/Mexico City/)).toBeInTheDocument();
});

test('saves assignments, converting due dates to UTC', async () => {
  const user = userEvent.setup();
  const { api, location } = setup();
  await screen.findByText('Capitals');

  await user.click(row('ben').getByRole('checkbox'));
  const benDue = row('ben').getByLabelText('Due date for ben');
  await user.clear(benDue);
  await user.type(benDue, '2026-10-05T09:30');
  await user.click(row('ana').getByRole('button', { name: 'No deadline' }));
  await user.click(screen.getByRole('button', { name: 'Save assignments' }));

  expect(api.callsTo('PUT /api/quizzes/9/assignments')[0].body).toEqual({
    assignments: [
      { userId: 2, dueAt: null },
      { userId: 3, dueAt: '2026-10-05T15:30:00.000Z' },
    ],
  });
  await waitFor(() => expect(location()).toBe('/admin'));
});

test('one due date can be applied to everyone selected', async () => {
  const user = userEvent.setup();
  const { api } = setup({ zone: 'UTC' });
  await screen.findByText('Capitals');
  await user.click(screen.getByRole('button', { name: 'Select all' }));
  expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();
  await user.type(screen.getByLabelText('Due date for everyone selected'), '2026-11-01T08:00');
  await user.click(screen.getByRole('button', { name: 'Apply' }));
  await user.click(screen.getByRole('button', { name: 'Save assignments' }));
  const sent = (api.callsTo('PUT /api/quizzes/9/assignments')[0].body as { assignments: { dueAt: string }[] }).assignments;
  expect(sent.map((a) => a.dueAt)).toEqual(Array(3).fill('2026-11-01T08:00:00.000Z'));
});

test('clear unassigns everyone', async () => {
  const user = userEvent.setup();
  const { api } = setup();
  await screen.findByText('Capitals');
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  await user.click(screen.getByRole('button', { name: 'Save assignments' }));
  expect(api.callsTo('PUT /api/quizzes/9/assignments')[0].body).toEqual({ assignments: [] });
});

test('flags past dates and warns about drafts', async () => {
  const user = userEvent.setup();
  setup({ published: false });
  await screen.findByText('Capitals');
  expect(screen.getByText(/This quiz is a draft/)).toBeInTheDocument();
  const due = row('ana').getByLabelText('Due date for ana');
  await user.clear(due);
  await user.type(due, '2020-01-01T10:00');
  expect(row('ana').getByText('In the past')).toBeInTheDocument();
});
