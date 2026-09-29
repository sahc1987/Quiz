import jwt from 'jsonwebtoken';
import { api, bearer, closeDb, createUser, resetDb } from './helpers.js';

beforeEach(resetDb);
afterAll(closeDb);

describe('POST /api/auth/register', () => {
  test('creates a regular user and returns a token', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ username: 'newbie', email: 'n@example.com', password: 'secret123' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ username: 'newbie', email: 'n@example.com', role: 'user' });
    expect(jwt.verify(res.body.token, 'test-secret')).toMatchObject({ username: 'newbie', role: 'user' });
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  test('ignores a requested admin role', async () => {
    const res = await api()
      .post('/api/auth/register')
      .send({ username: 'sneaky', password: 'secret123', role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
  });

  test.each([
    [{ password: 'secret123' }, 'username and password are required'],
    [{ username: 'x' }, 'username and password are required'],
    [{ username: 'x', password: '123' }, 'password must be at least 6 characters'],
  ])('rejects %j', async (body, error) => {
    const res = await api().post('/api/auth/register').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe(error);
  });

  test('rejects a taken username with 409', async () => {
    await createUser({ username: 'taken' });
    const res = await api().post('/api/auth/register').send({ username: 'taken', password: 'secret123' });
    expect(res.status).toBe(409);
  });
});

describe('POST /api/auth/login', () => {
  test('logs in with the right password', async () => {
    await createUser({ username: 'ana', password: 'right-pass' });
    const res = await api().post('/api/auth/login').send({ username: 'ana', password: 'right-pass' });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: 1, username: 'ana', email: null, role: 'user' });
    expect(typeof res.body.token).toBe('string');
  });

  test('rejects a wrong password and an unknown user the same way', async () => {
    await createUser({ username: 'ana', password: 'right-pass' });
    const wrong = await api().post('/api/auth/login').send({ username: 'ana', password: 'nope' });
    const unknown = await api().post('/api/auth/login').send({ username: 'ghost', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  test('requires both fields', async () => {
    const res = await api().post('/api/auth/login').send({ username: 'ana' });
    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me', () => {
  test('returns the current user', async () => {
    const { token } = await createUser({ username: 'ana', email: 'ana@example.com' });
    const res = await api().get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ username: 'ana', email: 'ana@example.com' });
  });

  test('401 without a token', async () => {
    expect((await api().get('/api/auth/me')).status).toBe(401);
  });

  test('401 with a token signed by someone else', async () => {
    const forged = jwt.sign({ id: 1, username: 'ana', role: 'admin' }, 'not-the-secret');
    expect((await api().get('/api/auth/me').set(bearer(forged))).status).toBe(401);
  });

  test('401 with an expired token', async () => {
    const expired = jwt.sign({ id: 1, username: 'ana', role: 'user' }, 'test-secret', { expiresIn: -10 });
    expect((await api().get('/api/auth/me').set(bearer(expired))).status).toBe(401);
  });

  test('404 when the user no longer exists', async () => {
    const ghost = jwt.sign({ id: 999, username: 'ghost', role: 'user' }, 'test-secret');
    expect((await api().get('/api/auth/me').set(bearer(ghost))).status).toBe(404);
  });
});

test('GET /api/health', async () => {
  const res = await api().get('/api/health');
  expect(res.body).toEqual({ ok: true });
});
