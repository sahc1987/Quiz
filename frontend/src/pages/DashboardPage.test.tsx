import { screen, within } from '@testing-library/react';
import DashboardPage from './DashboardPage';
import { mockApi } from '../test/mockApi';
import { adminUser, learner, renderWithProviders, signedIn } from '../test/utils';
import type { AdminUser, Attempt, QuizSummary } from '../types';

const hours = (h: number) => new Date(Date.now() + h * 3600e3).toISOString();

const quiz = (id: number, title: string, topic: string, extra: Partial<QuizSummary> = {}): QuizSummary => ({
  id,
  title,
  topic,
  description: `${title} description`,
  time_limit_seconds: 0,
  is_published: true,
  created_at: hours(-100),
  question_count: 4,
  assigned_at: hours(-48),
  due_at: null,
  ...extra,
});

const attempt = (id: number, q: QuizSummary, score: number, extra: Partial<Attempt> = {}): Attempt => ({
  id,
  quiz_id: q.id,
  quiz_title: q.title,
  quiz_topic: q.topic,
  score,
  total: 4,
  time_taken_seconds: 65,
  created_at: hours(-id),
  ...extra,
});

const section = (name: string) => screen.getByRole('heading', { name }).closest('section') as HTMLElement;

describe('learner dashboard', () => {
  const capitals = quiz(1, 'Capitals', 'Geography', { due_at: hours(-2) }); // overdue, not taken
  const algebra = quiz(2, 'Algebra', 'Math');
  const poems = quiz(3, 'Poems', 'Art', { due_at: hours(3) }); // due soon
  const attempts = [attempt(1, algebra, 3), attempt(2, algebra, 1)];

  beforeEach(() => {
    mockApi({
      'GET /api/quizzes': { quizzes: [capitals, algebra, poems] },
      'GET /api/attempts/me': { attempts },
    });
  });

  test('stat cards summarise progress and deadlines', async () => {
    renderWithProviders(<DashboardPage />, { state: signedIn(learner) });
    await screen.findByText('Assigned');
    expect(screen.getByText('Across 3 topics')).toBeInTheDocument();
    expect(screen.getByText('33% complete')).toBeInTheDocument();
    expect(screen.getByText('1 overdue')).toBeInTheDocument();
    // earliest deadline first
    expect(screen.getByText(/^Next:/)).toHaveTextContent(/Next: Capitals · due/);
    expect(screen.getByText('Top result: 75%')).toBeInTheDocument();
  });

  test('quiz cards show due state, best score and the right action', async () => {
    renderWithProviders(<DashboardPage />, { state: signedIn(learner) });
    const list = within(await screen.findByRole('heading', { name: 'Your Quizzes' }).then((h) => h.closest('section') as HTMLElement));
    const card = (t: string) => within(list.getByRole('heading', { name: t }).closest('div.flex-col') as HTMLElement);
    expect(card('Capitals').getByText('Overdue')).toBeInTheDocument();
    expect(card('Capitals').getByText(/Was due/)).toBeInTheDocument();
    expect(card('Poems').getByText('Due soon')).toBeInTheDocument();
    expect(card('Algebra').getByText('Completed')).toBeInTheDocument();
    expect(card('Algebra').getByText('Best 75%')).toBeInTheDocument();
    expect(card('Algebra').getByRole('link', { name: 'Retake' })).toHaveAttribute('href', '/quizzes/2');
    expect(card('Poems').getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/quizzes/3');
    // topic groups are alphabetical
    expect(list.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Art', 'Geography', 'Math']);
  });

  test('performance, recent results and best scores', async () => {
    renderWithProviders(<DashboardPage />, { state: signedIn(learner) });
    await screen.findByText('Assigned');
    expect(within(section('Performance by Topic')).getByLabelText('Math: 50% average, best 75%, over 2 attempts')).toBeInTheDocument();
    expect(within(section('Performance by Topic')).getByText('Last 2 attempts')).toBeInTheDocument();
    expect(within(section('Recent Results')).getByText('You scored 75% — 3 of 4 correct in 1m 5s.')).toBeInTheDocument();
    expect(within(section('Your Best Scores')).getByText('1st place')).toBeInTheDocument();
  });

  test('the search filters the quiz list', async () => {
    renderWithProviders(<DashboardPage />, { route: '/?q=poe', state: signedIn(learner) });
    const list = within(await screen.findByRole('heading', { name: 'Your Quizzes' }).then((h) => h.closest('section') as HTMLElement));
    expect(list.getByText(/1 result for “poe”/)).toBeInTheDocument();
    expect(list.getByRole('heading', { name: 'Poems' })).toBeInTheDocument();
    expect(list.queryByRole('heading', { name: 'Capitals' })).not.toBeInTheDocument();
  });

  test('suggests practising the weakest topic', async () => {
    const art = attempt(3, poems, 0);
    mockApi({
      'GET /api/quizzes': { quizzes: [capitals, algebra, poems] },
      'GET /api/attempts/me': { attempts: [...attempts, art] },
    });
    renderWithProviders(<DashboardPage />, { state: signedIn(learner) });
    const tip = await screen.findByText(/is your weakest topic/);
    expect(tip).toHaveTextContent('Art is your weakest topic. Another go at Poems (averaging 0%) is the quickest win.');
    expect(screen.getByRole('link', { name: 'Practice' })).toHaveAttribute('href', '/quizzes/3');
  });

  test('shows an error from the API', async () => {
    mockApi({ 'GET /api/quizzes': { quizzes: [] } }); // attempts/me is not mocked -> 404
    renderWithProviders(<DashboardPage />, { state: signedIn(learner) });
    expect(await screen.findByText(/Not mocked/)).toBeInTheDocument();
  });
});

describe('admin dashboard', () => {
  const pub = quiz(1, 'Capitals', 'Geography', { assignee_count: 2 });
  const draft = quiz(2, 'Draft Quiz', 'Math', { is_published: false });
  const users: AdminUser[] = [
    { id: 2, username: 'ana', email: null, role: 'user' },
    { id: 3, username: 'ben', email: null, role: 'user' },
    { id: 1, username: 'admin', email: null, role: 'admin' },
  ];
  const attempts = [
    attempt(1, pub, 4, { username: 'ana', user_id: 2 }),
    attempt(2, pub, 2, { username: 'ben', user_id: 3 }),
    attempt(3, pub, 3, { username: 'ana', user_id: 2 }),
  ];

  beforeEach(() => {
    mockApi({
      'GET /api/quizzes': { quizzes: [pub, draft] },
      'GET /api/attempts': { attempts },
      'GET /api/users': { users },
    });
  });

  test('stats cover quizzes, users, attempts and scores', async () => {
    renderWithProviders(<DashboardPage />, { state: signedIn(adminUser) });
    expect(await screen.findByText('1 published · 1 draft')).toBeInTheDocument();
    expect(screen.getByText('2 learners · 1 admin')).toBeInTheDocument();
    expect(screen.getByText('2 of 2 learners have taken a quiz')).toBeInTheDocument();
    expect(screen.getByText('3 in the last 7 days')).toBeInTheDocument();
    expect(screen.getByText('100% of attempts scored 50%+')).toBeInTheDocument();
  });

  test('top scorers are ranked by average', async () => {
    renderWithProviders(<DashboardPage />, { state: signedIn(adminUser) });
    const podium = within(await screen.findByRole('heading', { name: 'Top Scorers' }).then((h) => h.closest('section') as HTMLElement));
    expect(podium.getByText('87.5')).toBeInTheDocument(); // ana: (100 + 75) / 2
    expect(podium.getByText('50.0')).toBeInTheDocument(); // ben
  });

  test('quiz table lists every quiz with status and actions, and filters by search', async () => {
    renderWithProviders(<DashboardPage />, { route: '/?q=draft', state: signedIn(adminUser) });
    const table = within(await screen.findByRole('table'));
    expect(table.getByText('Draft Quiz')).toBeInTheDocument();
    expect(table.getByText('Draft')).toBeInTheDocument();
    expect(table.queryByText('Capitals')).not.toBeInTheDocument();
    expect(table.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/admin/quizzes/2/edit');
    expect(table.getByRole('link', { name: 'Assign' })).toHaveAttribute('href', '/admin/quizzes/2/assign');
    expect(screen.getByRole('link', { name: /New quiz/ })).toHaveAttribute('href', '/admin/quizzes/new');
  });

  test('recent activity names who took what', async () => {
    renderWithProviders(<DashboardPage />, { state: signedIn(adminUser) });
    const activity = within(await screen.findByRole('heading', { name: 'Recent Activity' }).then((h) => h.closest('section') as HTMLElement));
    expect(activity.getByText('ana scored 100% — 4 of 4 correct in 1m 5s.')).toBeInTheDocument();
    expect(activity.getByRole('link', { name: 'View All' })).toHaveAttribute('href', '/history');
  });
});
