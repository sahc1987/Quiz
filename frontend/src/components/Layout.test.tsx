import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Layout from './Layout';
import { mockApi } from '../test/mockApi';
import { adminUser, learner, renderWithProviders, signedIn } from '../test/utils';
import { setToken } from '../api';

beforeEach(() => {
  mockApi({ 'GET /api/notifications': { notifications: [], hasMore: false, unreadCount: 0 } });
});

// The bell fetches on mount; wait for it so updates land inside the test.
const bellLoaded = (store: { getState: () => { notifications: { loaded: boolean } } }) =>
  waitFor(() => expect(store.getState().notifications.loaded).toBe(true));

const sidebar = () => screen.getAllByRole('navigation', { name: 'Main' })[0];

test('learners get Dashboard and History only', async () => {
  const { store } = renderWithProviders(<Layout />, { state: signedIn(learner) });
  const nav = within(sidebar());
  expect(nav.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
  expect(nav.getByRole('link', { name: 'History' })).toBeInTheDocument();
  expect(nav.queryByRole('link', { name: 'Settings' })).not.toBeInTheDocument();
  expect(nav.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  await bellLoaded(store);
});

test('admins also get Quizzes, Users and Settings', async () => {
  const { store } = renderWithProviders(<Layout />, { state: signedIn(adminUser) });
  const nav = within(sidebar());
  for (const name of ['Dashboard', 'Quizzes', 'Users', 'Settings', 'History']) {
    expect(nav.getByRole('link', { name })).toBeInTheDocument();
  }
  await bellLoaded(store);
});

test('shows the configured app name and the user', async () => {
  const { store } = renderWithProviders(<Layout />, {
    state: signedIn(learner, { settings: { appName: 'Test Academy', timeZone: null, loaded: true } }),
  });
  expect(screen.getByText('Welcome to Test Academy')).toBeInTheDocument();
  expect(screen.getAllByText('Test Academy').length).toBeGreaterThan(0);
  expect(screen.getByText('ana')).toBeInTheDocument();
  await bellLoaded(store);
});

test('search goes to the dashboard with ?q=', async () => {
  const user = userEvent.setup();
  const { location, store } = renderWithProviders(<Layout />, { route: '/history' });
  await bellLoaded(store);
  await user.type(screen.getByRole('searchbox', { name: 'Search quizzes' }), 'world history{Enter}');
  expect(location()).toBe('/?q=world%20history');
  await user.clear(screen.getByRole('searchbox'));
  await user.click(screen.getByRole('button', { name: 'Search' }));
  expect(location()).toBe('/');
});

test('logout clears the session and goes to the login page', async () => {
  setToken('abc');
  const user = userEvent.setup();
  const { store, location } = renderWithProviders(<Layout />);
  await bellLoaded(store);
  await user.click(screen.getByRole('button', { name: 'Log out' }));
  expect(location()).toBe('/login');
  expect(store.getState().auth.user).toBeNull();
  expect(store.getState().notifications.loaded).toBe(false);
  expect(localStorage.getItem('quiz_token')).toBeNull();
});
