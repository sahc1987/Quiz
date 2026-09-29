import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  ActivityList,
  AttemptCalendar,
  Panel,
  RecentScores,
  StatCard,
  StatDays,
  StatProgress,
  TopScorers,
  TopicChart,
  TopicSummary,
} from './DashboardWidgets';
import { StarIcon } from './icons';
import { renderWithProviders, signedIn, learner } from '../test/utils';
import type { Attempt, QuizSummary } from '../types';

const attempt = (id: number, created_at: string, score: number, total = 4, extra: Partial<Attempt> = {}): Attempt => ({
  id,
  quiz_id: 1,
  quiz_title: `Quiz ${id}`,
  quiz_topic: 'Math',
  score,
  total,
  time_taken_seconds: 30,
  created_at,
  ...extra,
});

describe('Panel and StatCard', () => {
  test('Panel renders a titled section with an action', () => {
    renderWithProviders(<Panel title="Hello" action={<button>Go</button>}>body</Panel>);
    expect(screen.getByRole('heading', { name: 'Hello' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
  });

  test('StatCard shows label, value, detail and footer', () => {
    renderWithProviders(<StatCard label="Quizzes" value={8} color="#f07470" icon={StarIcon} sub="8 published" footer={<p>foot</p>} />);
    expect(screen.getByText('Quizzes')).toBeInTheDocument();
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.getByText('8 published')).toBeInTheDocument();
    expect(screen.getByText('foot')).toBeInTheDocument();
  });

  test('StatProgress clamps its bar to 0–100%', () => {
    const { container } = renderWithProviders(<StatProgress pct={140} color="#000000" caption="cap" />);
    expect(container.querySelector('[style*="width"]')).toHaveStyle({ width: '100%' });
    expect(screen.getByText('cap')).toBeInTheDocument();
  });
});

describe('StatDays', () => {
  test('counts attempts per day for the last 7 days in the app zone', () => {
    jest.useFakeTimers({ now: new Date('2026-09-28T12:00:00Z') });
    renderWithProviders(
      <StatDays
        color="#000000"
        caption="Last week"
        dates={['2026-09-28T01:00:00Z', '2026-09-28T02:00:00Z', '2026-09-26T10:00:00Z', '2026-09-10T10:00:00Z']}
      />,
    );
    expect(screen.getByLabelText('Mon, Sep 28: 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Sat, Sep 26: 1')).toBeInTheDocument();
    expect(screen.getByLabelText('Tue, Sep 22: 0')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Sep 21/)).not.toBeInTheDocument(); // outside the window
  });
});

describe('topic performance', () => {
  const data = [
    { topic: 'Math', avg: 88, best: 100, attempts: 4 },
    { topic: 'Art', avg: 43, best: 100, attempts: 7 },
    { topic: 'Geography', avg: 42, best: 50, attempts: 6 },
  ];

  test('TopicChart draws every topic with exact bar widths and best markers', () => {
    renderWithProviders(<TopicChart data={data} />);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    const math = screen.getByLabelText('Math: 88% average, best 100%, over 4 attempts');
    expect(math.querySelector('.bg-dash-purple')).toHaveStyle({ width: '88%' });
    const geo = screen.getByLabelText(/^Geography/);
    expect(geo.querySelector('.bg-slate-800')).toHaveStyle({ left: '50%' });
  });

  test('TopicChart empty state', () => {
    renderWithProviders(<TopicChart data={[]} />);
    expect(screen.getByText('No attempts yet.')).toBeInTheDocument();
  });

  test('TopicSummary names the strongest and weakest topics', () => {
    renderWithProviders(<TopicSummary data={data} overall={57} attempts={17} />);
    expect(screen.getByText('57%')).toBeInTheDocument();
    expect(screen.getByText('17 attempts')).toBeInTheDocument();
    expect(screen.getByText('Math')).toBeInTheDocument();
    expect(screen.getByText('Geography')).toBeInTheDocument();
  });

  test('TopicSummary with a single topic has nothing to practice', () => {
    renderWithProviders(<TopicSummary data={[data[0]]} overall={88} attempts={4} />);
    expect(screen.getByText('Try more topics')).toBeInTheDocument();
  });
});

describe('RecentScores', () => {
  test('one column per attempt, oldest first, pass/fail coloured', () => {
    const attempts = [attempt(3, '2026-09-28T03:00:00Z', 4), attempt(2, '2026-09-28T02:00:00Z', 0), attempt(1, '2026-09-28T01:00:00Z', 2)];
    renderWithProviders(<RecentScores attempts={attempts} />);
    expect(screen.getByText('Last 3 attempts')).toBeInTheDocument();
    expect(screen.getByText('2 of 3 passed')).toBeInTheDocument();
    const cols = screen.getAllByLabelText(/^Quiz \d: /);
    expect(cols.map((c) => c.getAttribute('aria-label')?.split(':')[0])).toEqual(['Quiz 1', 'Quiz 2', 'Quiz 3']);
    expect(cols[0]).toHaveClass('bg-emerald-500');
    expect(cols[1]).toHaveClass('bg-rose-400');
    expect(cols[1]).toHaveStyle({ height: '3px' });
  });
});

describe('TopScorers', () => {
  const scorer = (name: string, pct: number) => ({
    key: name,
    name,
    sub: '3 attempts',
    pct,
    stats: [{ label: 'Best', value: '100%' }],
  });

  test('podium for the top three, ranked list for the rest', () => {
    renderWithProviders(
      <TopScorers items={['ana', 'ben', 'cy', 'dee', 'eve'].map((n, i) => scorer(n, 100 - i * 10))} />,
    );
    expect(screen.getByText('1st place')).toBeInTheDocument();
    expect(screen.getByText('3rd place')).toBeInTheDocument();
    expect(screen.getByText('100.0')).toBeInTheDocument();
    const list = screen.getByRole('list');
    expect(within(list).getByText('4th')).toBeInTheDocument();
    expect(within(list).getByText('dee')).toBeInTheDocument();
    expect(within(list).getByText('60.0%')).toBeInTheDocument();
  });

  test('empty state', () => {
    renderWithProviders(<TopScorers items={[]} />);
    expect(screen.getByText('No scores yet.')).toBeInTheDocument();
  });
});

describe('ActivityList', () => {
  test('shows items with zone-formatted dates', () => {
    renderWithProviders(<ActivityList items={[{ id: 1, title: 'Capitals', body: 'ana scored 50%', date: '2026-09-28T02:30:00Z' }]} />, {
      state: signedIn(learner, { settings: { appName: 'QuizApp', timeZone: 'America/Mexico_City', loaded: true } }),
    });
    expect(screen.getByText('Capitals')).toBeInTheDocument();
    expect(screen.getByText(/Sep 27, 2026/)).toBeInTheDocument(); // still the 27th in Mexico City
  });
});

describe('AttemptCalendar', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-09-28T12:00:00Z'), advanceTimers: true }));

  const attempts = [
    attempt(1, '2026-09-28T09:00:00Z', 4, 4, { username: 'ana' }),
    attempt(2, '2026-09-28T10:00:00Z', 1, 4, { username: 'ben' }),
    attempt(3, '2026-09-15T10:00:00Z', 2, 4, { username: 'ana' }),
  ];

  test('shades days by attempt count and opens on today', () => {
    renderWithProviders(<AttemptCalendar attempts={attempts} showUser />);
    expect(screen.getByText('September 2026')).toBeInTheDocument();
    const today = screen.getByRole('button', { name: /Monday, September 28, 2 attempts, today/ });
    expect(today).toHaveAttribute('aria-pressed', 'true');
    expect(today).toHaveStyle({ backgroundColor: '#27784a' }); // busiest day = darkest
    expect(screen.getByRole('button', { name: /September 15, 1 attempt$/ })).toHaveStyle({ backgroundColor: '#97d8ab' });
    expect(screen.getByText('2 attempts · avg 63%')).toBeInTheDocument();
    expect(screen.getByText('ana ·')).toBeInTheDocument();
  });

  test('clicking a day shows its details', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    renderWithProviders(<AttemptCalendar attempts={attempts} />);
    await user.click(screen.getByRole('button', { name: /September 15/ }));
    expect(screen.getByText('Tuesday, Sep 15')).toBeInTheDocument();
    expect(screen.getByText('1 attempt · avg 50%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /September 16, no attempts/ }));
    expect(screen.getByText('Nothing happened on this day.')).toBeInTheDocument();
  });

  test('month navigation', async () => {
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    renderWithProviders(<AttemptCalendar attempts={attempts} />);
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByText('October 2026')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByText('August 2026')).toBeInTheDocument();
  });

  test('marks quiz creation and due dates', () => {
    const created = [{ id: 9, title: 'Fresh Quiz', created_at: '2026-09-28T08:00:00Z' } as QuizSummary];
    const due = [
      { quizId: 1, title: 'Late one', dueAt: '2026-09-28T11:00:00Z', state: 'overdue' as const },
      { quizId: 2, title: 'Done one', dueAt: '2026-09-28T13:00:00Z', state: 'done' as const },
    ];
    renderWithProviders(<AttemptCalendar attempts={[]} created={created} due={due} />);
    expect(screen.getByRole('button', { name: /September 28, no attempts, 1 quiz created, 2 due \(1 not taken\)/ })).toBeInTheDocument();
    expect(screen.getByText(/1 quiz created/)).toBeInTheDocument();
    expect(screen.getByText('Late one')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();
    expect(screen.getByText('Due date')).toBeInTheDocument(); // legend
  });

  test('uses the app time zone to decide the day', () => {
    // 02:30 UTC on the 29th is still the 28th in Mexico City
    renderWithProviders(<AttemptCalendar attempts={[attempt(5, '2026-09-29T02:30:00Z', 4)]} />, {
      state: signedIn(learner, { settings: { appName: 'QuizApp', timeZone: 'America/Mexico_City', loaded: true } }),
    });
    expect(screen.getByRole('button', { name: /September 28, 1 attempt, today/ })).toBeInTheDocument();
    expect(screen.getByText('8:30 PM')).toBeInTheDocument();
  });
});
