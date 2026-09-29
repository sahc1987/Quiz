import { getToken, setToken } from '../api';
import { setupStore } from '../store';
import { mockApi, reply } from '../test/mockApi';
import { bootstrapAuth, login, logout, register } from './auth/authSlice';
import { fetchSettings, saveSettings } from './settings/settingsSlice';
import {
  dismissNotification,
  fetchLatestNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  resetNotifications,
} from './notifications/notificationsSlice';

const ana = { id: 2, username: 'ana', email: null, role: 'user' as const };

describe('auth', () => {
  test('login stores the token and user', async () => {
    mockApi({ 'POST /api/auth/login': { token: 't1', user: ana } });
    const store = setupStore();
    await store.dispatch(login({ username: 'ana', password: 'pw' }));
    expect(store.getState().auth).toEqual({ user: ana, status: 'authenticated', error: null });
    expect(getToken()).toBe('t1');
  });

  test('a failed login keeps the server message', async () => {
    mockApi({ 'POST /api/auth/login': reply(401, { error: 'Invalid credentials' }) });
    const store = setupStore();
    const result = await store.dispatch(login({ username: 'ana', password: 'no' }));
    expect(result.payload).toBe('Invalid credentials');
    expect(store.getState().auth).toMatchObject({ user: null, status: 'unauthenticated', error: 'Invalid credentials' });
  });

  test('register signs the new user in', async () => {
    const { calls } = mockApi({ 'POST /api/auth/register': { token: 't2', user: ana } });
    const store = setupStore();
    await store.dispatch(register({ username: 'ana', email: 'a@x.com', password: 'secret1' }));
    expect(calls[0].body).toEqual({ username: 'ana', email: 'a@x.com', password: 'secret1' });
    expect(store.getState().auth.user).toEqual(ana);
    expect(getToken()).toBe('t2');
  });

  test('bootstrap restores a session from a stored token', async () => {
    setToken('saved');
    mockApi({ 'GET /api/auth/me': { user: ana } });
    const store = setupStore();
    await store.dispatch(bootstrapAuth());
    expect(store.getState().auth).toMatchObject({ user: ana, status: 'authenticated' });
  });

  test('bootstrap without a token, or with a bad one, ends signed out', async () => {
    const { calls } = mockApi({ 'GET /api/auth/me': reply(401, { error: 'expired' }) });
    const store = setupStore();
    await store.dispatch(bootstrapAuth());
    expect(calls).toHaveLength(0);
    expect(store.getState().auth.status).toBe('unauthenticated');

    setToken('bad');
    await store.dispatch(bootstrapAuth());
    expect(store.getState().auth.status).toBe('unauthenticated');
    expect(getToken()).toBeNull();
  });

  test('logout clears the token and user', () => {
    setToken('t');
    const store = setupStore({ auth: { user: ana, status: 'authenticated', error: null } });
    store.dispatch(logout());
    expect(store.getState().auth.user).toBeNull();
    expect(getToken()).toBeNull();
  });
});

describe('settings', () => {
  test('defaults before loading', () => {
    expect(setupStore().getState().settings).toEqual({ appName: 'QuizApp', timeZone: null, loaded: false });
  });

  test('fetch loads the saved values', async () => {
    mockApi({ 'GET /api/settings': { settings: { appName: 'Academy', timeZone: 'Asia/Tokyo' } } });
    const store = setupStore();
    await store.dispatch(fetchSettings());
    expect(store.getState().settings).toEqual({ appName: 'Academy', timeZone: 'Asia/Tokyo', loaded: true });
  });

  test('a failed fetch keeps the defaults but marks loaded', async () => {
    mockApi({ 'GET /api/settings': reply(500, { error: 'down' }) });
    const store = setupStore();
    await store.dispatch(fetchSettings());
    expect(store.getState().settings).toEqual({ appName: 'QuizApp', timeZone: null, loaded: true });
  });

  test('save sends changes and stores the result; errors are returned', async () => {
    const { calls } = mockApi({ 'PUT /api/settings': { settings: { appName: 'New', timeZone: null } } });
    const store = setupStore();
    await store.dispatch(saveSettings({ appName: 'New', timeZone: null }));
    expect(calls[0].body).toEqual({ appName: 'New', timeZone: null });
    expect(store.getState().settings.appName).toBe('New');

    mockApi({ 'PUT /api/settings': reply(400, { error: 'Unknown time zone' }) });
    const failed = await store.dispatch(saveSettings({ timeZone: 'Nope' }));
    expect(failed.payload).toBe('Unknown time zone');
    expect(store.getState().settings.appName).toBe('New');
  });
});

describe('notifications', () => {
  const n = (id: number, read = false) => ({
    id,
    type: 'assigned' as const,
    quiz_id: 1,
    data: { quizTitle: 'Q' },
    read_at: read ? '2026-01-01T00:00:00Z' : null,
    created_at: '2026-01-01T00:00:00Z',
  });

  test('fetch fills the bell', async () => {
    const { calls } = mockApi({ 'GET /api/notifications': { notifications: [n(2), n(1, true)], hasMore: false, unreadCount: 1 } });
    const store = setupStore();
    await store.dispatch(fetchLatestNotifications());
    expect(calls[0].search).toBe('?limit=8');
    expect(store.getState().notifications).toMatchObject({ unreadCount: 1, loaded: true });
    expect(store.getState().notifications.latest).toHaveLength(2);
  });

  test('read, read-all and dismiss call the API then refresh from the server', async () => {
    let unread = 2;
    const { callsTo } = mockApi({
      'POST /api/notifications/5/read': () => {
        unread = 1;
        return { ok: true };
      },
      'POST /api/notifications/read-all': () => {
        unread = 0;
        return { ok: true };
      },
      'DELETE /api/notifications/5': { ok: true },
      'GET /api/notifications': () => ({ notifications: [], hasMore: false, unreadCount: unread }),
    });
    const store = setupStore();
    await store.dispatch(markNotificationRead(5));
    expect(store.getState().notifications.unreadCount).toBe(1);
    await store.dispatch(markAllNotificationsRead());
    expect(store.getState().notifications.unreadCount).toBe(0);
    await store.dispatch(dismissNotification(5));
    expect(callsTo('DELETE /api/notifications/5')).toHaveLength(1);
    expect(callsTo('GET /api/notifications')).toHaveLength(3);
  });

  test('reset clears everything (on logout)', async () => {
    mockApi({ 'GET /api/notifications': { notifications: [n(1)], hasMore: false, unreadCount: 1 } });
    const store = setupStore();
    await store.dispatch(fetchLatestNotifications());
    store.dispatch(resetNotifications());
    expect(store.getState().notifications).toEqual({ latest: [], unreadCount: 0, loaded: false });
  });
});
