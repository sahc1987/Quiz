import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotificationsPage from './NotificationsPage';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import type { AppNotification } from '../types';

const note = (id: number, read = false): AppNotification => ({
  id,
  type: id % 2 ? 'assigned' : 'overdue',
  quiz_id: 100 + id,
  data: { quizTitle: `Quiz ${id}`, dueAt: '2026-10-02T17:00:00Z' },
  read_at: read ? '2026-09-28T00:00:00Z' : null,
  created_at: '2026-09-28T00:00:00Z',
});

/** A fake server holding `all` notifications (newest = highest id). */
function server(all: AppNotification[]) {
  const db = { all };
  const api = mockApi({
    'GET /api/notifications': (c: { search: string }) => {
      const q = new URLSearchParams(c.search);
      const limit = Number(q.get('limit') ?? 20);
      const before = Number(q.get('before') ?? Infinity);
      let list = db.all.filter((n) => n.id < before).sort((a, b) => b.id - a.id);
      if (q.get('unread') === '1') list = list.filter((n) => !n.read_at);
      return {
        notifications: list.slice(0, limit),
        hasMore: list.length > limit,
        unreadCount: db.all.filter((n) => !n.read_at).length,
      };
    },
    'POST /api/notifications/read-all': () => {
      db.all = db.all.map((n) => ({ ...n, read_at: n.read_at ?? 'now' }));
      return { ok: true };
    },
  });
  // per-id read / dismiss
  const original = api.fetchMock.getMockImplementation()!;
  api.fetchMock.mockImplementation(async (input: string, init: RequestInit = {}) => {
    const m = /\/api\/notifications\/(\d+)(\/read)?$/.exec(new URL(input).pathname);
    if (m) {
      const id = Number(m[1]);
      if (m[2]) db.all = db.all.map((n) => (n.id === id ? { ...n, read_at: 'now' } : n));
      else db.all = db.all.filter((n) => n.id !== id);
      api.calls.push({ method: init.method ?? 'GET', path: new URL(input).pathname, search: '', body: undefined, headers: {} });
      return { ok: true, status: 200, json: async () => ({ ok: true }) } as Response;
    }
    return original(input, init);
  });
  return { api, db };
}

const rows = () => screen.getAllByRole('listitem');

test('lists notifications with unread count and an unread filter', async () => {
  server([note(1, true), note(2), note(3)]);
  const user = userEvent.setup();
  renderWithProviders(<NotificationsPage />);
  await waitFor(() => expect(rows()).toHaveLength(3));
  expect(screen.getByText('2 unread')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Unread (2)' }));
  await waitFor(() => expect(rows()).toHaveLength(2));
  expect(screen.getByRole('tab', { name: 'Unread (2)' })).toHaveAttribute('aria-selected', 'true');
});

test('mark one read, dismiss one, mark all read', async () => {
  const { api } = server([note(1), note(2), note(3)]);
  const user = userEvent.setup();
  renderWithProviders(<NotificationsPage />);
  await waitFor(() => expect(rows()).toHaveLength(3));

  await user.click(within(rows()[0]).getByRole('button', { name: 'Mark as read' }));
  await waitFor(() => expect(screen.getByText('2 unread')).toBeInTheDocument());

  await user.click(within(rows()[2]).getByRole('button', { name: 'Dismiss' }));
  await waitFor(() => expect(rows()).toHaveLength(2));

  await user.click(screen.getByRole('button', { name: 'Mark all read' }));
  expect(await screen.findByText('You’re all caught up.')).toBeInTheDocument();
  expect(api.calls.some((c) => c.path === '/api/notifications/read-all')).toBe(true);
  expect(screen.getByRole('button', { name: 'Mark all read' })).toBeDisabled();
});

test('opening a notification marks it read and navigates', async () => {
  server([note(3)]);
  const user = userEvent.setup();
  const { location } = renderWithProviders(<NotificationsPage />, { route: '/notifications' });
  await waitFor(() => expect(rows()).toHaveLength(1));
  await user.click(within(rows()[0]).getByRole('button', { name: /New quiz assigned/ }));
  expect(location()).toBe('/quizzes/103');
});

test('loads older notifications page by page', async () => {
  server(Array.from({ length: 25 }, (_, i) => note(i + 1, true)));
  const user = userEvent.setup();
  renderWithProviders(<NotificationsPage />);
  await waitFor(() => expect(rows()).toHaveLength(20));
  await user.click(screen.getByRole('button', { name: 'Load older' }));
  await waitFor(() => expect(rows()).toHaveLength(25));
  expect(screen.queryByRole('button', { name: 'Load older' })).not.toBeInTheDocument();
});

test('empty state', async () => {
  server([]);
  renderWithProviders(<NotificationsPage />);
  expect(await screen.findByText('No notifications yet.')).toBeInTheDocument();
});
