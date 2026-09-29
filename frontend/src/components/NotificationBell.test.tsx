import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NotificationBell from './NotificationBell';
import { mockApi } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import type { AppNotification } from '../types';

const note = (id: number, type: AppNotification['type'], read = false, quiz_id: number | null = 7): AppNotification => ({
  id,
  type,
  quiz_id,
  data: { quizTitle: `Quiz ${id}`, dueAt: '2026-10-02T17:00:00Z' },
  read_at: read ? '2026-09-28T00:00:00Z' : null,
  created_at: new Date().toISOString(),
});

function setup(items: AppNotification[], unread = items.filter((n) => !n.read_at).length) {
  const state = { items, unread };
  const api = mockApi({
    'GET /api/notifications': () => ({ notifications: state.items, hasMore: false, unreadCount: state.unread }),
    'POST /api/notifications/read-all': () => {
      state.unread = 0;
      state.items = state.items.map((n) => ({ ...n, read_at: n.read_at ?? 'now' }));
      return { ok: true };
    },
  });
  return { api, state };
}

test('shows the unread count on the bell', async () => {
  setup([note(1, 'assigned'), note(2, 'due_soon'), note(3, 'overdue', true)]);
  renderWithProviders(<NotificationBell />);
  expect(await screen.findByRole('button', { name: 'Notifications, 2 unread' })).toHaveTextContent('2');
});

test('caps the badge at 99+', async () => {
  setup([], 150);
  renderWithProviders(<NotificationBell />);
  expect(await screen.findByText('99+')).toBeInTheDocument();
});

test('opens a dropdown listing notifications, and Escape closes it', async () => {
  setup([note(1, 'assigned'), note(2, 'due_soon')]);
  const user = userEvent.setup();
  renderWithProviders(<NotificationBell />);
  await user.click(await screen.findByRole('button', { name: /Notifications, 2 unread/ }));
  const dialog = screen.getByRole('dialog', { name: 'Notifications' });
  expect(dialog).toHaveTextContent('New quiz assigned');
  expect(dialog).toHaveTextContent('Due soon');
  expect(dialog).toHaveTextContent('2 new');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('clicking a notification marks it read and opens its link', async () => {
  const { api, state } = setup([note(4, 'due_soon')]);
  api.fetchMock.mockClear();
  const user = userEvent.setup();
  const { location } = renderWithProviders(<NotificationBell />);
  await user.click(await screen.findByRole('button', { name: /1 unread/ }));
  state.unread = 0;
  const readCall = mockApi({
    'POST /api/notifications/4/read': { ok: true },
    'GET /api/notifications': () => ({ notifications: [], hasMore: false, unreadCount: 0 }),
  });
  await user.click(screen.getByRole('button', { name: /Due soon/ }));
  expect(location()).toBe('/quizzes/7');
  await waitFor(() => expect(readCall.callsTo('POST /api/notifications/4/read')).toHaveLength(1));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument();
});

test('mark all read clears the badge', async () => {
  const { api } = setup([note(1, 'assigned'), note(2, 'overdue')]);
  const user = userEvent.setup();
  renderWithProviders(<NotificationBell />);
  await user.click(await screen.findByRole('button', { name: /2 unread/ }));
  await user.click(screen.getByRole('button', { name: 'Mark all read' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument());
  expect(api.callsTo('POST /api/notifications/read-all')).toHaveLength(1);
});

test('empty state and the "View all" link', async () => {
  setup([]);
  const user = userEvent.setup();
  const { location } = renderWithProviders(<NotificationBell />);
  await user.click(await screen.findByRole('button', { name: 'Notifications' }));
  expect(await screen.findByText("You're all caught up.")).toBeInTheDocument();
  await user.click(screen.getByRole('link', { name: 'View all notifications' }));
  expect(location()).toBe('/notifications');
});

test('polls every 30 seconds', async () => {
  jest.useFakeTimers();
  const { api } = setup([]);
  renderWithProviders(<NotificationBell />);
  await act(async () => {});
  expect(api.callsTo('GET /api/notifications')).toHaveLength(1);
  await act(async () => {
    jest.advanceTimersByTime(30_000);
  });
  expect(api.callsTo('GET /api/notifications')).toHaveLength(2);
});
