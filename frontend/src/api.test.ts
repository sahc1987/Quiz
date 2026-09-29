import { ApiError, api, getToken, setToken } from './api';
import { mockApi, reply } from './test/mockApi';

test('sends JSON with the stored token and returns the body', async () => {
  setToken('abc');
  const { calls } = mockApi({ 'POST /api/things': { ok: 1 } });
  const out = await api<{ ok: number }>('/api/things', { method: 'POST', body: { a: 1 } });
  expect(out).toEqual({ ok: 1 });
  expect(calls[0]).toMatchObject({ method: 'POST', path: '/api/things', body: { a: 1 } });
  expect(calls[0].headers).toMatchObject({ Authorization: 'Bearer abc', 'Content-Type': 'application/json' });
});

test('omits the Authorization header without a token', async () => {
  const { calls } = mockApi({ 'GET /api/things': {} });
  await api('/api/things');
  expect(calls[0].headers).not.toHaveProperty('Authorization');
});

test('throws ApiError with the server message and status', async () => {
  mockApi({ 'GET /api/things': reply(400, { error: 'Bad thing' }) });
  await expect(api('/api/things')).rejects.toEqual(expect.objectContaining({ message: 'Bad thing', status: 400 }));
  await expect(api('/api/things')).rejects.toBeInstanceOf(ApiError);
});

test('a 401 clears the stored token', async () => {
  setToken('stale');
  mockApi({ 'GET /api/things': reply(401, { error: 'Invalid or expired token' }) });
  await expect(api('/api/things')).rejects.toThrow('Invalid or expired token');
  expect(getToken()).toBeNull();
});

test('a 204 resolves to null', async () => {
  mockApi({ 'DELETE /api/things': reply(204) });
  await expect(api('/api/things', { method: 'DELETE' })).resolves.toBeNull();
});
