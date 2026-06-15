import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import type { AdminUser, Role } from '../types';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // create-user form
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ users: AdminUser[] }>('/api/users')
      .then((res) => setUsers(res.users))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function createUser(e: FormEvent) {
    e.preventDefault();
    setFormError('');
    setSuccess('');
    setSaving(true);
    try {
      const res = await api<{ user: AdminUser }>('/api/users', {
        method: 'POST',
        body: { username, email, password, role },
      });
      setUsers((prev) => [res.user, ...prev]);
      setSuccess(`Created ${res.user.role} "${res.user.username}".`);
      setUsername('');
      setEmail('');
      setPassword('');
      setRole('user');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">👥 Manage users</h1>
      <p className="mb-6 text-sm font-semibold text-slate-500">
        Create accounts and review existing users.
      </p>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Create user */}
        <form onSubmit={createUser} className="card space-y-4 lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-800">➕ New user</h2>
          <div>
            <label className="label">Username</label>
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="label">Email (optional)</label>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              required
            />
          </div>
          <div>
            <label className="label">Role</label>
            <div className="flex gap-2">
              {(['user', 'admin'] as Role[]).map((r) => (
                <button
                  type="button"
                  key={r}
                  onClick={() => setRole(r)}
                  className={`flex-1 rounded-xl border-2 px-3 py-2 text-sm font-bold capitalize transition-colors ${
                    role === r
                      ? 'border-brand-400 bg-brand-50 text-brand-700'
                      : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {r === 'admin' ? '🛠️ Admin' : '🎓 User'}
                </button>
              ))}
            </div>
          </div>

          {formError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
              {formError}
            </p>
          )}
          {success && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
              {success}
            </p>
          )}

          <button className="btn-primary w-full" disabled={saving}>
            {saving ? 'Creating…' : 'Create user'}
          </button>
        </form>

        {/* Users list */}
        <div className="lg:col-span-3">
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="skeleton h-14" />
              ))}
            </div>
          ) : error ? (
            <p className="text-red-600">{error}</p>
          ) : (
            <div className="overflow-hidden rounded-3xl border border-white/70 bg-white/80 shadow-card backdrop-blur-sm">
              <div className="flex items-center justify-between bg-gradient-to-r from-brand-50 to-accent-400/10 px-5 py-3 text-sm font-bold text-slate-500">
                <span>{users.length} user{users.length === 1 ? '' : 's'}</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {users.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-sm font-extrabold uppercase text-white">
                      {u.username.slice(0, 2)}
                    </span>
                    <span className="font-bold text-slate-800">{u.username}</span>
                    <span className={u.role === 'admin' ? 'badge-brand' : 'badge-slate'}>
                      {u.role}
                    </span>
                    {u.email && (
                      <span className="ml-auto text-sm text-slate-400">{u.email}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
