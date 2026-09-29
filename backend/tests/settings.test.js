import { api, bearer, closeDb, createCast, resetDb } from './helpers.js';

let cast;
beforeEach(async () => {
  await resetDb();
  cast = await createCast();
});
afterAll(closeDb);

const put = (token, body) => api().put('/api/settings').set(bearer(token)).send(body);

test('defaults when nothing is saved, readable without login', async () => {
  const res = await api().get('/api/settings');
  expect(res.status).toBe(200);
  expect(res.body.settings).toEqual({ appName: 'QuizApp', timeZone: null });
});

test('admins can rename the app and set a time zone', async () => {
  const res = await put(cast.admin.token, { appName: '  Test Academy  ', timeZone: 'America/Mexico_City' });
  expect(res.status).toBe(200);
  expect(res.body.settings).toEqual({ appName: 'Test Academy', timeZone: 'America/Mexico_City' });
  expect((await api().get('/api/settings')).body.settings.appName).toBe('Test Academy');
});

test('fields can be updated independently, and the zone can be cleared', async () => {
  await put(cast.admin.token, { appName: 'One', timeZone: 'Asia/Tokyo' });
  await put(cast.admin.token, { appName: 'Two' });
  expect((await api().get('/api/settings')).body.settings).toEqual({ appName: 'Two', timeZone: 'Asia/Tokyo' });
  await put(cast.admin.token, { timeZone: null });
  expect((await api().get('/api/settings')).body.settings).toEqual({ appName: 'Two', timeZone: null });
});

test.each([
  [{ appName: '   ' }, 'App name is required'],
  [{ appName: 42 }, 'App name is required'],
  [{ appName: 'x'.repeat(41) }, 'App name must be 40 characters or fewer'],
  [{ timeZone: 'Mars/Olympus' }, 'Unknown time zone'],
  [{ timeZone: 5 }, 'Unknown time zone'],
])('rejects %j', async (body, error) => {
  const res = await put(cast.admin.token, body);
  expect(res.status).toBe(400);
  expect(res.body.error).toBe(error);
});

test('an invalid field means nothing is saved', async () => {
  await put(cast.admin.token, { appName: 'Keep me' });
  await put(cast.admin.token, { appName: 'Not saved', timeZone: 'Nope/Zone' });
  expect((await api().get('/api/settings')).body.settings.appName).toBe('Keep me');
});

test('only admins can change settings', async () => {
  expect((await put(cast.ana.token, { appName: 'Hacked' })).status).toBe(403);
  expect((await api().put('/api/settings').send({ appName: 'Hacked' })).status).toBe(401);
});
