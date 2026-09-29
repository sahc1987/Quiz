import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QuizEditorPage from './QuizEditorPage';
import { mockApi, reply } from '../test/mockApi';
import { adminUser, renderWithProviders, signedIn } from '../test/utils';

const admin = signedIn(adminUser);

async function fillValidQuiz(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Title'), 'Capitals');
  await user.clear(screen.getByLabelText('Topic'));
  await user.type(screen.getByLabelText('Topic'), 'Geography');
  await user.clear(screen.getByLabelText('Time limit (minutes)'));
  await user.type(screen.getByLabelText('Time limit (minutes)'), '2');
  await user.type(screen.getByLabelText('Description'), 'World capitals');
  await user.type(screen.getByPlaceholderText('Question text'), 'Capital of France?');
  await user.type(screen.getByPlaceholderText('Option 1'), 'Paris');
  await user.type(screen.getByPlaceholderText('Option 2'), 'Rome');
  await user.click(screen.getAllByRole('checkbox', { name: 'Correct?' })[0]);
}

test('creates a quiz with questions, options and a time limit', async () => {
  const api = mockApi({ 'POST /api/quizzes': reply(201, { quiz: { id: 1 } }) });
  const user = userEvent.setup();
  const { location } = renderWithProviders(<QuizEditorPage />, { route: '/admin/quizzes/new', path: '/admin/quizzes/new', state: admin });
  expect(screen.getByRole('heading', { name: /New quiz/ })).toBeInTheDocument();

  await fillValidQuiz(user);
  await user.click(screen.getByRole('checkbox', { name: /Published/ })); // save as draft
  await user.click(screen.getByRole('button', { name: 'Create quiz' }));

  expect(api.callsTo('POST /api/quizzes')[0].body).toEqual({
    title: 'Capitals',
    description: 'World capitals',
    topic: 'Geography',
    time_limit_seconds: 120,
    is_published: false,
    questions: [
      {
        text: 'Capital of France?',
        options: [
          { text: 'Paris', is_correct: true },
          { text: 'Rome', is_correct: false },
        ],
      },
    ],
  });
  await waitFor(() => expect(location()).toBe('/admin'));
});

test.each([
  ['a title', async () => {}, 'Title is required.'],
  [
    'question text',
    async (user: ReturnType<typeof userEvent.setup>) => user.type(screen.getByLabelText('Title'), 'T'),
    'Question 1 needs text.',
  ],
  [
    'option text',
    async (user: ReturnType<typeof userEvent.setup>) => {
      await user.type(screen.getByLabelText('Title'), 'T');
      await user.type(screen.getByPlaceholderText('Question text'), 'Q');
      await user.type(screen.getByPlaceholderText('Option 1'), 'a');
    },
    'Question 1 has an empty option.',
  ],
  [
    'a correct answer',
    async (user: ReturnType<typeof userEvent.setup>) => {
      await user.type(screen.getByLabelText('Title'), 'T');
      await user.type(screen.getByPlaceholderText('Question text'), 'Q');
      await user.type(screen.getByPlaceholderText('Option 1'), 'a');
      await user.type(screen.getByPlaceholderText('Option 2'), 'b');
    },
    'Question 1 needs at least one correct answer.',
  ],
])('requires %s before saving', async (_what, fill, message) => {
  const api = mockApi({});
  const user = userEvent.setup();
  renderWithProviders(<QuizEditorPage />, { state: admin });
  await fill(user);
  await user.click(screen.getByRole('button', { name: 'Create quiz' }));
  expect(screen.getByText(message)).toBeInTheDocument();
  expect(api.calls).toHaveLength(0);
});

test('adds and removes questions and options', async () => {
  mockApi({});
  const user = userEvent.setup();
  renderWithProviders(<QuizEditorPage />, { state: admin });
  await user.click(screen.getByRole('button', { name: '+ Add question' }));
  expect(screen.getAllByPlaceholderText('Question text')).toHaveLength(2);
  await user.click(screen.getAllByRole('button', { name: 'Remove' })[1]);
  expect(screen.getAllByPlaceholderText('Question text')).toHaveLength(1);

  await user.click(screen.getByRole('button', { name: '+ Add option' }));
  expect(screen.getByPlaceholderText('Option 3')).toBeInTheDocument();
  expect(screen.getAllByTitle('Remove option')).toHaveLength(3);
  await user.click(screen.getAllByTitle('Remove option')[2]);
  expect(screen.queryByPlaceholderText('Option 3')).not.toBeInTheDocument();
  expect(screen.queryByTitle('Remove option')).not.toBeInTheDocument(); // 2 is the minimum
});

test('edits an existing quiz', async () => {
  const api = mockApi({
    'GET /api/quizzes/7': {
      quiz: {
        id: 7,
        title: 'Old title',
        description: null,
        topic: 'Math',
        time_limit_seconds: 300,
        is_published: true,
        questions: [{ id: 1, text: '2+2?', position: 0, options: [{ id: 1, text: '4', is_correct: true, position: 0 }, { id: 2, text: '5', is_correct: false, position: 1 }] }],
      },
    },
    'PUT /api/quizzes/7': { quiz: { id: 7 } },
  });
  const user = userEvent.setup();
  const { location } = renderWithProviders(<QuizEditorPage />, { route: '/admin/quizzes/7/edit', path: '/admin/quizzes/:id/edit', state: admin });
  expect(await screen.findByDisplayValue('Old title')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /Edit quiz/ })).toBeInTheDocument();
  expect(screen.getByLabelText('Time limit (minutes)')).toHaveValue(5);
  expect(within(screen.getAllByRole('checkbox', { name: '✓ Correct' })[0].closest('div') as HTMLElement)).toBeTruthy();

  await user.clear(screen.getByLabelText('Title'));
  await user.type(screen.getByLabelText('Title'), 'New title');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));
  expect(api.callsTo('PUT /api/quizzes/7')[0].body).toMatchObject({ title: 'New title', topic: 'Math', time_limit_seconds: 300 });
  await waitFor(() => expect(location()).toBe('/admin'));
});

test('shows a server error', async () => {
  mockApi({ 'POST /api/quizzes': reply(500, { error: 'Failed to create quiz' }) });
  const user = userEvent.setup();
  renderWithProviders(<QuizEditorPage />, { state: admin });
  await fillValidQuiz(user);
  await user.click(screen.getByRole('button', { name: 'Create quiz' }));
  expect(await screen.findByText('Failed to create quiz')).toBeInTheDocument();
});
