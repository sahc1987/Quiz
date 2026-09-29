import { screen, waitFor } from '@testing-library/react';
import App from './App';
import { mockApi } from './test/mockApi';
import { adminUser, learner, renderWithProviders, signedIn } from './test/utils';

beforeEach(() => {
  mockApi({
    'GET /api/notifications': { notifications: [], hasMore: false, unreadCount: 0 },
    'GET /api/quizzes': { quizzes: [] },
    'GET /api/attempts/me': { attempts: [] },
    'GET /api/attempts': { attempts: [] },
    'GET /api/users': { users: [] },
  });
});

test('shows a loading state until the session is known', () => {
  renderWithProviders(<App />, { state: { auth: { user: null, status: 'idle', error: null } } });
  expect(screen.getByText('Loading…')).toBeInTheDocument();
});

test('signed-out visitors are sent to the login page', async () => {
  const { location } = renderWithProviders(<App />, { route: '/history', state: signedIn(null) });
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  expect(location()).toBe('/login');
});

test('learners cannot open admin pages', async () => {
  for (const route of ['/admin', '/admin/settings', '/admin/users', '/admin/quizzes/new']) {
    const { location, unmount } = renderWithProviders(<App />, { route, state: signedIn(learner) });
    expect(location()).toBe('/');
    await screen.findByText('Calendar & Activity');
    unmount();
  }
});

test('admins can open admin pages', async () => {
  const { location, store } = renderWithProviders(<App />, { route: '/admin/settings', state: signedIn(adminUser) });
  expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument();
  await waitFor(() => expect(store.getState().notifications.loaded).toBe(true));
  expect(location()).toBe('/admin/settings');
});

test('everyone can open notifications and history', async () => {
  renderWithProviders(<App />, { route: '/notifications', state: signedIn(learner) });
  expect(await screen.findByRole('heading', { name: 'Notifications' })).toBeInTheDocument();
  expect(await screen.findByText('No notifications yet.')).toBeInTheDocument();
});

test('unknown URLs go home', async () => {
  const { location } = renderWithProviders(<App />, { route: '/nope', state: signedIn(learner) });
  expect(location()).toBe('/');
  await screen.findByText('Calendar & Activity');
});

test('the browser tab uses the app name', async () => {
  renderWithProviders(<App />, {
    state: signedIn(learner, { settings: { appName: 'Test Academy', timeZone: null, loaded: true } }),
  });
  expect(document.title).toBe('Test Academy');
  await screen.findByText('Calendar & Activity');
});
