import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminQuizzesPage from './AdminQuizzesPage';
import AdminUsersPage from './AdminUsersPage';
import HistoryPage from './HistoryPage';
import { mockApi, reply } from '../test/mockApi';
import { adminUser, learner, renderWithProviders, signedIn } from '../test/utils';
import type { AdminUser, Attempt, QuizSummary } from '../types';

const admin = signedIn(adminUser);

describe('AdminQuizzesPage', () => {
  const quizzes: QuizSummary[] = [
    { id: 1, title: 'Capitals', topic: 'Geography', description: null, time_limit_seconds: 0, is_published: true, created_at: '', question_count: 4, assignee_count: 2 },
    { id: 2, title: 'Draft Quiz', topic: 'Math', description: null, time_limit_seconds: 0, is_published: false, created_at: '', question_count: 1, assignee_count: 0 },
  ];

  test('lists quizzes with topic, counts, status and actions', async () => {
    mockApi({ 'GET /api/quizzes': { quizzes } });
    renderWithProviders(<AdminQuizzesPage />, { state: admin });
    const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1);
    expect(within(rows[0]).getByText('👥 2 users')).toBeInTheDocument();
    expect(within(rows[0]).getByText('● Published')).toBeInTheDocument();
    expect(within(rows[1]).getByText('nobody')).toBeInTheDocument();
    expect(within(rows[1]).getByText('● Draft')).toBeInTheDocument();
    expect(within(rows[0]).getByRole('link', { name: 'Assign' })).toHaveAttribute('href', '/admin/quizzes/1/assign');
    expect(within(rows[0]).getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/admin/quizzes/1/edit');
    expect(screen.getByRole('link', { name: '+ New quiz' })).toHaveAttribute('href', '/admin/quizzes/new');
  });

  test('delete asks for confirmation first', async () => {
    const api = mockApi({ 'GET /api/quizzes': { quizzes }, 'DELETE /api/quizzes/2': { ok: true } });
    const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const user = userEvent.setup();
    renderWithProviders(<AdminQuizzesPage />, { state: admin });
    const draftRow = (await screen.findByText('Draft Quiz')).closest('tr') as HTMLElement;

    await user.click(within(draftRow).getByRole('button', { name: 'Delete' }));
    expect(confirm).toHaveBeenCalledWith('Delete "Draft Quiz"? This cannot be undone.');
    expect(api.callsTo('DELETE /api/quizzes/2')).toHaveLength(0);

    await user.click(within(draftRow).getByRole('button', { name: 'Delete' }));
    expect(api.callsTo('DELETE /api/quizzes/2')).toHaveLength(1);
    expect(screen.queryByText('Draft Quiz')).not.toBeInTheDocument();
  });

  test('empty state', async () => {
    mockApi({ 'GET /api/quizzes': { quizzes: [] } });
    renderWithProviders(<AdminQuizzesPage />, { state: admin });
    expect(await screen.findByText('No quizzes yet. Create your first one.')).toBeInTheDocument();
  });
});

describe('AdminUsersPage', () => {
  const users: AdminUser[] = [
    { id: 2, username: 'ana', email: 'ana@example.com', role: 'user' },
    { id: 1, username: 'admin', email: null, role: 'admin' },
  ];

  test('creates a user and adds them to the list', async () => {
    const api = mockApi({
      'GET /api/users': { users },
      'POST /api/users': (c: { body: { username: string; role: string } }) =>
        reply(201, { user: { id: 3, username: c.body.username, email: null, role: c.body.role } }),
    });
    const user = userEvent.setup();
    renderWithProviders(<AdminUsersPage />, { state: admin });
    expect(await screen.findByText('2 users')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Username'), 'carl');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: '🛠️ Admin' }));
    await user.click(screen.getByRole('button', { name: 'Create user' }));

    expect(api.callsTo('POST /api/users')[0].body).toEqual({ username: 'carl', email: '', password: 'secret123', role: 'admin' });
    expect(await screen.findByText('Created admin "carl".')).toBeInTheDocument();
    expect(screen.getByText('3 users')).toBeInTheDocument();
    expect(screen.getByLabelText('Username')).toHaveValue('');
  });

  test('shows a create error', async () => {
    mockApi({ 'GET /api/users': { users }, 'POST /api/users': reply(409, { error: 'username or email already taken' }) });
    const user = userEvent.setup();
    renderWithProviders(<AdminUsersPage />, { state: admin });
    await screen.findByText('2 users');
    await user.type(screen.getByLabelText('Username'), 'ana');
    await user.type(screen.getByLabelText('Password'), 'secret123');
    await user.click(screen.getByRole('button', { name: 'Create user' }));
    expect(await screen.findByText('username or email already taken')).toBeInTheDocument();
  });

  test('edits a user in place', async () => {
    const api = mockApi({
      'GET /api/users': { users },
      'PUT /api/users/2': { user: { id: 2, username: 'ana2', email: 'ana@example.com', role: 'user' } },
    });
    const user = userEvent.setup();
    renderWithProviders(<AdminUsersPage />, { state: admin });
    const anaRow = (await screen.findByText('ana')).closest('li') as HTMLElement;
    await user.click(within(anaRow).getByRole('button', { name: 'Edit' }));

    const name = screen.getByLabelText('Username', { selector: '#edit-username' });
    expect(name).toHaveValue('ana');
    await user.clear(name);
    await user.type(name, 'ana2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(api.callsTo('PUT /api/users/2')[0].body).toEqual({ username: 'ana2', email: 'ana@example.com', password: '', role: 'user' });
    expect(await screen.findByText('ana2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
  });

  test('cancel leaves a user unchanged; save errors are shown', async () => {
    mockApi({ 'GET /api/users': { users }, 'PUT /api/users/2': reply(409, { error: 'username or email already taken' }) });
    const user = userEvent.setup();
    renderWithProviders(<AdminUsersPage />, { state: admin });
    const anaRow = (await screen.findByText('ana')).closest('li') as HTMLElement;
    await user.click(within(anaRow).getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByLabelText('Username', { selector: '#edit-username' })).not.toBeInTheDocument();

    await user.click(within((screen.getByText('ana').closest('li') as HTMLElement)).getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('username or email already taken')).toBeInTheDocument();
  });
});

describe('HistoryPage', () => {
  const attempts: Attempt[] = [
    { id: 2, quiz_id: 1, quiz_title: 'Capitals', quiz_topic: 'Geography', score: 1, total: 4, time_taken_seconds: 125, created_at: '2026-09-29T02:30:00Z' },
    { id: 1, quiz_id: 1, quiz_title: 'Capitals', quiz_topic: 'Geography', score: 4, total: 4, time_taken_seconds: null, created_at: '2026-09-20T10:00:00Z' },
  ];

  test('lists attempts with score, result, time and a zone-formatted date', async () => {
    const api = mockApi({ 'GET /api/attempts/me': { attempts } });
    renderWithProviders(<HistoryPage />, {
      state: signedIn(learner, { settings: { appName: 'QuizApp', timeZone: 'America/Mexico_City', loaded: true } }),
    });
    const rows = within(await screen.findByRole('table')).getAllByRole('row').slice(1);
    expect(api.calls[0].path).toBe('/api/attempts/me');
    expect(within(rows[0]).getByText('1 / 4')).toBeInTheDocument();
    expect(within(rows[0]).getByText('25%')).toHaveClass('text-rose-600');
    expect(within(rows[0]).getByText('2:05')).toBeInTheDocument();
    expect(within(rows[0]).getByText(/Sep 28, 2026/)).toBeInTheDocument(); // 8:30 PM on the 28th in Mexico City
    expect(within(rows[1]).getByText('100%')).toHaveClass('text-emerald-600');
    expect(within(rows[1]).getByText('—')).toBeInTheDocument();
  });

  test('empty and error states', async () => {
    mockApi({ 'GET /api/attempts/me': { attempts: [] } });
    const { unmount } = renderWithProviders(<HistoryPage />);
    expect(await screen.findByText("You haven't taken any quizzes yet.")).toBeInTheDocument();
    unmount();
    mockApi({ 'GET /api/attempts/me': reply(500, { error: 'Internal server error' }) });
    renderWithProviders(<HistoryPage />);
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();
  });
});
