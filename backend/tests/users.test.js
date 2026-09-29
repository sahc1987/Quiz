import { api, bearer, closeDb, createCast, resetDb } from './helpers.js';

let cast;
beforeEach(async () => {
  await resetDb();
  cast = await createCast();
});
afterAll(closeDb);

describe('GET /api/users', () => {
  test('lists learners first, then admins, each alphabetically', async () => {
    const res = await api().get('/api/users').set(bearer(cast.admin.token));
    expect(res.status).toBe(200);
    expect(res.body.users.map((u) => u.username)).toEqual(['ana', 'ben', 'admin']);
    expect(res.body.users[0]).not.toHaveProperty('password_hash');
  });

  test('is admin-only', async () => {
    expect((await api().get('/api/users').set(bearer(cast.ana.token))).status).toBe(403);
    expect((await api().get('/api/users')).status).toBe(401);
  });
});

describe('POST /api/users', () => {
  test('creates a user or an admin', async () => {
    const user = await api()
      .post('/api/users')
      .set(bearer(cast.admin.token))
      .send({ username: '  carl ', password: 'secret123' });
    expect(user.status).toBe(201);
    expect(user.body.user).toMatchObject({ username: 'carl', role: 'user' });

    const admin = await api()
      .post('/api/users')
      .set(bearer(cast.admin.token))
      .send({ username: 'boss', password: 'secret123', role: 'admin' });
    expect(admin.body.user.role).toBe('admin');

    // the new account can log in
    const login = await api().post('/api/auth/login').send({ username: 'carl', password: 'secret123' });
    expect(login.status).toBe(200);
  });

  test('validates input', async () => {
    const noName = await api().post('/api/users').set(bearer(cast.admin.token)).send({ password: 'secret123' });
    expect(noName.status).toBe(400);
    const short = await api().post('/api/users').set(bearer(cast.admin.token)).send({ username: 'x', password: '12' });
    expect(short.status).toBe(400);
    const dup = await api().post('/api/users').set(bearer(cast.admin.token)).send({ username: 'ana', password: 'secret123' });
    expect(dup.status).toBe(409);
  });

  test('is admin-only', async () => {
    const res = await api().post('/api/users').set(bearer(cast.ana.token)).send({ username: 'x', password: 'secret123' });
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/users/:id', () => {
  test('updates name, email and role without touching the password', async () => {
    const res = await api()
      .put(`/api/users/${cast.ana.user.id}`)
      .set(bearer(cast.admin.token))
      .send({ username: 'ana2', email: 'ana@example.com', role: 'admin' });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: cast.ana.user.id, username: 'ana2', email: 'ana@example.com', role: 'admin' });
    const login = await api().post('/api/auth/login').send({ username: 'ana2', password: 'secret123' });
    expect(login.status).toBe(200);
  });

  test('changes the password when one is given', async () => {
    await api()
      .put(`/api/users/${cast.ana.user.id}`)
      .set(bearer(cast.admin.token))
      .send({ username: 'ana', password: 'brand-new' });
    expect((await api().post('/api/auth/login').send({ username: 'ana', password: 'secret123' })).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ username: 'ana', password: 'brand-new' })).status).toBe(200);
  });

  test('validates input and missing users', async () => {
    const t = bearer(cast.admin.token);
    expect((await api().put(`/api/users/${cast.ana.user.id}`).set(t).send({ username: ' ' })).status).toBe(400);
    expect((await api().put(`/api/users/${cast.ana.user.id}`).set(t).send({ username: 'ana', password: '1' })).status).toBe(400);
    expect((await api().put(`/api/users/${cast.ana.user.id}`).set(t).send({ username: 'ben' })).status).toBe(409);
    expect((await api().put('/api/users/999').set(t).send({ username: 'x' })).status).toBe(404);
    expect((await api().put('/api/users/abc').set(t).send({ username: 'x' })).status).toBe(404);
  });

  test('is admin-only', async () => {
    const res = await api().put(`/api/users/${cast.ben.user.id}`).set(bearer(cast.ana.token)).send({ username: 'x' });
    expect(res.status).toBe(403);
  });
});
