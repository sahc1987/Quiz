import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPage from './SettingsPage';
import { mockApi, reply } from '../test/mockApi';
import { adminUser, renderWithProviders, signedIn } from '../test/utils';

const state = (appName = 'QuizApp', timeZone: string | null = null) =>
  signedIn(adminUser, { settings: { appName, timeZone, loaded: true } });

test('shows the saved values', () => {
  renderWithProviders(<SettingsPage />, { state: state('Academy', 'Asia/Tokyo') });
  expect(screen.getByLabelText('Name')).toHaveValue('Academy');
  expect(screen.getByLabelText('Zone')).toHaveValue('Asia/Tokyo (GMT+9)');
  expect(screen.getByText('7/40')).toBeInTheDocument();
  expect(screen.getByText(/Current time there/)).toBeInTheDocument();
});

test('searching the zone list', async () => {
  const user = userEvent.setup();
  renderWithProviders(<SettingsPage />, { state: state() });
  await user.type(screen.getByLabelText('Zone'), '+9');
  expect(screen.getByRole('option', { name: /Asia\/Tokyo/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Europe\/Madrid/ })).not.toBeInTheDocument();
});

test('saving is disabled until something changes', async () => {
  const user = userEvent.setup();
  renderWithProviders(<SettingsPage />, { state: state() });
  const save = screen.getByRole('button', { name: 'Save settings' });
  expect(save).toBeDisabled();
  await user.type(screen.getByLabelText('Name'), '!');
  expect(save).toBeEnabled();
});

test('saves a new name and zone and updates the store', async () => {
  const api = mockApi({
    'PUT /api/settings': (c: { body: { appName: string; timeZone: string | null } }) => ({ settings: c.body }),
  });
  const user = userEvent.setup();
  const { store } = renderWithProviders(<SettingsPage />, { state: state() });
  await user.clear(screen.getByLabelText('Name'));
  await user.type(screen.getByLabelText('Name'), '  Test Academy ');
  await user.type(screen.getByLabelText('Zone'), 'mexico city');
  await user.click(screen.getByRole('option', { name: /America\/Mexico City/ }));
  expect(screen.getByRole('button', { name: 'Use my zone (UTC)' })).toBeInTheDocument(); // the test browser runs in UTC
  await user.click(screen.getByRole('button', { name: 'Save settings' }));

  expect(api.callsTo('PUT /api/settings')[0].body).toEqual({ appName: 'Test Academy', timeZone: 'America/Mexico_City' });
  expect(await screen.findByText('Settings saved.')).toBeInTheDocument();
  expect(store.getState().settings).toMatchObject({ appName: 'Test Academy', timeZone: 'America/Mexico_City' });
});

test('"Not set" sends null, and "Use my zone" picks the browser zone', async () => {
  const api = mockApi({ 'PUT /api/settings': (c: { body: object }) => ({ settings: c.body }) });
  const user = userEvent.setup();
  renderWithProviders(<SettingsPage />, { state: state('QuizApp', 'Asia/Tokyo') });
  await user.click(screen.getByRole('button', { name: /Use my zone \(UTC\)/ }));
  expect((screen.getByLabelText('Zone') as HTMLInputElement).value).toMatch(/^UTC \(GMT/);
  await user.type(screen.getByLabelText('Zone'), 'not set');
  await user.click(screen.getByRole('option', { name: /Not set/ }));
  await user.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(api.callsTo('PUT /api/settings')[0].body).toEqual({ appName: 'QuizApp', timeZone: null });
});

test('a blank name is refused before calling the API; server errors are shown', async () => {
  const api = mockApi({ 'PUT /api/settings': reply(400, { error: 'Unknown time zone' }) });
  const user = userEvent.setup();
  renderWithProviders(<SettingsPage />, { state: state() });
  await user.clear(screen.getByLabelText('Name'));
  await user.type(screen.getByLabelText('Name'), '   ');
  await user.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(screen.getByText('App name is required.')).toBeInTheDocument();
  expect(api.calls).toHaveLength(0);

  await user.clear(screen.getByLabelText('Name'));
  await user.type(screen.getByLabelText('Name'), 'Academy');
  await user.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(await screen.findByText('Unknown time zone')).toBeInTheDocument();
});
