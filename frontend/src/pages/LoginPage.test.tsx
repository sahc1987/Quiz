import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginPage from './LoginPage';
import { mockApi, reply } from '../test/mockApi';
import { learner, renderWithProviders, signedIn } from '../test/utils';

const signedOut = signedIn(null);

test('signs in and goes to the dashboard', async () => {
  const { calls } = mockApi({ 'POST /api/auth/login': { token: 'tok', user: learner } });
  const user = userEvent.setup();
  const { location, store } = renderWithProviders(<LoginPage />, { route: '/login', state: signedOut });
  await user.type(screen.getByLabelText('Username'), 'ana');
  await user.type(screen.getByLabelText('Password'), 'secret123');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(calls[0].body).toEqual({ username: 'ana', password: 'secret123' });
  await waitFor(() => expect(location()).toBe('/'));
  expect(store.getState().auth.user).toEqual(learner);
});

test('shows the server error on a bad login', async () => {
  mockApi({ 'POST /api/auth/login': reply(401, { error: 'Invalid credentials' }) });
  const user = userEvent.setup();
  const { location } = renderWithProviders(<LoginPage />, { route: '/login', state: signedOut });
  await user.type(screen.getByLabelText('Username'), 'ana');
  await user.type(screen.getByLabelText('Password'), 'wrong');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
  expect(location()).toBe('/login');
});

test('register mode asks for an email and registers', async () => {
  const { calls } = mockApi({ 'POST /api/auth/register': { token: 'tok', user: learner } });
  const user = userEvent.setup();
  renderWithProviders(<LoginPage />, { route: '/login', state: signedOut });
  expect(screen.queryByLabelText('Email (optional)')).not.toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Register' }));
  expect(screen.getByRole('tab', { name: 'Register' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('heading', { name: 'Create your account' })).toBeInTheDocument();
  await user.type(screen.getByLabelText('Username'), 'ana');
  await user.type(screen.getByLabelText('Email (optional)'), 'ana@example.com');
  await user.type(screen.getByLabelText('Password'), 'secret123');
  await user.click(screen.getByRole('button', { name: 'Create account' }));
  expect(calls[0]).toMatchObject({ path: '/api/auth/register', body: { username: 'ana', email: 'ana@example.com', password: 'secret123' } });
});

test('switching tabs clears the error', async () => {
  mockApi({ 'POST /api/auth/login': reply(401, { error: 'Invalid credentials' }) });
  const user = userEvent.setup();
  renderWithProviders(<LoginPage />, { route: '/login', state: signedOut });
  await user.type(screen.getByLabelText('Username'), 'ana');
  await user.type(screen.getByLabelText('Password'), 'wrong');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
  await user.click(screen.getByRole('tab', { name: 'Register' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('the password can be shown and hidden', async () => {
  const user = userEvent.setup();
  renderWithProviders(<LoginPage />, { route: '/login', state: signedOut });
  const password = screen.getByLabelText('Password');
  expect(password).toHaveAttribute('type', 'password');
  await user.click(screen.getByRole('button', { name: 'Show password' }));
  expect(password).toHaveAttribute('type', 'text');
  await user.click(screen.getByRole('button', { name: 'Hide password' }));
  expect(password).toHaveAttribute('type', 'password');
});

test('demo buttons fill in the credentials', async () => {
  const { calls } = mockApi({ 'POST /api/auth/login': { token: 'tok', user: learner } });
  const user = userEvent.setup();
  renderWithProviders(<LoginPage />, { route: '/login', state: signedOut });
  await user.click(screen.getByRole('tab', { name: 'Register' }));
  await user.click(screen.getByRole('button', { name: /Learner/ }));
  expect(screen.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText('Username')).toHaveValue('user');
  expect(screen.getByLabelText('Password')).toHaveValue('user123');
  await user.click(screen.getByRole('button', { name: /Admin/ }));
  expect(screen.getByLabelText('Username')).toHaveValue('admin');
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(calls[0].body).toEqual({ username: 'admin', password: 'admin123' });
});

test('shows the app name', () => {
  renderWithProviders(<LoginPage />, {
    state: { ...signedOut, settings: { appName: 'Test Academy', timeZone: null, loaded: true } },
  });
  expect(screen.getAllByText('Test Academy').length).toBeGreaterThan(0);
  expect(screen.getByText('Sign in to Test Academy to continue.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
});

test('already signed in redirects home', async () => {
  const { location } = renderWithProviders(<LoginPage />, { route: '/login', state: signedIn(learner) });
  await waitFor(() => expect(location()).toBe('/'));
});
