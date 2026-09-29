import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TakeQuizPage from './TakeQuizPage';
import { mockApi, reply } from '../test/mockApi';
import { renderWithProviders } from '../test/utils';
import type { Quiz } from '../types';

const quiz = (time_limit_seconds = 0): Quiz => ({
  id: 5,
  title: 'Capitals',
  description: 'World capitals',
  topic: 'Geography',
  time_limit_seconds,
  is_published: true,
  created_by: 1,
  created_at: '2026-09-01T00:00:00Z',
  questions: [
    { id: 10, text: 'Capital of France?', position: 0, options: [{ id: 100, text: 'Paris', position: 0 }, { id: 101, text: 'Rome', position: 1 }] },
    {
      id: 11,
      text: 'Which are in Europe?',
      position: 1,
      options: [
        { id: 110, text: 'Spain', position: 0 },
        { id: 111, text: 'Italy', position: 1 },
        { id: 112, text: 'Peru', position: 2 },
      ],
    },
  ],
});

const result = {
  score: 1,
  total: 2,
  results: [
    { questionId: 10, correct: true, correctOptionIds: [100], selectedOptionIds: [100] },
    { questionId: 11, correct: false, correctOptionIds: [110, 111], selectedOptionIds: [110] },
  ],
};

const renderQuiz = () => renderWithProviders(<TakeQuizPage />, { route: '/quizzes/5', path: '/quizzes/:id' });

test('answers one question at a time, then submits and shows the review', async () => {
  const api = mockApi({
    'GET /api/quizzes/5': { quiz: quiz() },
    'POST /api/quizzes/5/start': { started_at: 'now' },
    'POST /api/quizzes/5/submit': result,
  });
  const user = userEvent.setup();
  renderQuiz();

  expect(await screen.findByRole('heading', { name: 'Capitals' })).toBeInTheDocument();
  expect(api.callsTo('POST /api/quizzes/5/start')).toHaveLength(1);
  expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();

  // must pick something before continuing
  await user.click(screen.getByRole('button', { name: 'Confirm & continue' }));
  expect(screen.getByText('Select at least one answer to continue.')).toBeInTheDocument();

  await user.click(screen.getByRole('checkbox', { name: /Paris/ }));
  expect(screen.queryByText('Select at least one answer to continue.')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Confirm & continue' }));

  expect(screen.getByText('Which are in Europe?')).toBeInTheDocument();
  await user.click(screen.getByRole('checkbox', { name: /Spain/ }));
  await user.click(screen.getByRole('checkbox', { name: /Peru/ }));
  await user.click(screen.getByRole('checkbox', { name: /Peru/ })); // toggles off again
  await user.click(screen.getByRole('button', { name: 'Confirm & finish' }));

  expect(screen.getByText("You've answered every question.")).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Submit quiz' }));

  expect(await screen.findByText('You scored 1 / 2')).toBeInTheDocument();
  expect(api.callsTo('POST /api/quizzes/5/submit')[0].body).toEqual({ answers: { 10: [100], 11: [110] } });
  expect(screen.getByText(/50% correct/)).toBeInTheDocument();
  expect(screen.getAllByText('✓ correct').length).toBeGreaterThan(0);
});

test('retake starts over', async () => {
  mockApi({
    'GET /api/quizzes/5': { quiz: quiz() },
    'POST /api/quizzes/5/start': {},
    'POST /api/quizzes/5/submit': result,
  });
  const user = userEvent.setup();
  renderQuiz();
  for (const [option, button] of [[/Paris/, 'Confirm & continue'], [/Spain/, 'Confirm & finish']] as const) {
    await user.click(await screen.findByRole('checkbox', { name: option }));
    await user.click(screen.getByRole('button', { name: button }));
  }
  await user.click(screen.getByRole('button', { name: 'Submit quiz' }));
  await user.click(await screen.findByRole('button', { name: 'Retake' }));
  expect(screen.getByText('Question 1 of 2')).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: /Paris/ })).not.toBeChecked();
});

test('shows a submit error and lets you try again', async () => {
  mockApi({
    'GET /api/quizzes/5': { quiz: quiz() },
    'POST /api/quizzes/5/start': {},
    'POST /api/quizzes/5/submit': reply(400, { error: 'Time limit exceeded' }),
  });
  const user = userEvent.setup();
  renderQuiz();
  for (const [option, button] of [[/Paris/, 'Confirm & continue'], [/Spain/, 'Confirm & finish']] as const) {
    await user.click(await screen.findByRole('checkbox', { name: option }));
    await user.click(screen.getByRole('button', { name: button }));
  }
  await user.click(screen.getByRole('button', { name: 'Submit quiz' }));
  expect(await screen.findByText('Time limit exceeded')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Submit quiz' })).toBeEnabled();
});

test('a missing quiz shows the error', async () => {
  mockApi({ 'GET /api/quizzes/5': reply(404, { error: 'Quiz not found' }) });
  renderQuiz();
  expect(await screen.findByText('Quiz not found')).toBeInTheDocument();
});

test('timed quizzes count down and submit automatically at zero', async () => {
  jest.useFakeTimers();
  const api = mockApi({
    'GET /api/quizzes/5': { quiz: quiz(3) },
    'POST /api/quizzes/5/start': {},
    'POST /api/quizzes/5/submit': { ...result, score: 0 },
  });
  renderQuiz();
  await act(async () => {});
  expect(screen.getByTitle(/Time remaining/)).toHaveTextContent('0:03');

  for (let i = 0; i < 4; i++) {
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
  }
  await waitFor(() => expect(api.callsTo('POST /api/quizzes/5/submit')).toHaveLength(1));
  expect(await screen.findByText(/Time's up — your quiz was submitted automatically/)).toBeInTheDocument();
  expect(screen.getByText('You scored 0 / 2')).toBeInTheDocument();
});
