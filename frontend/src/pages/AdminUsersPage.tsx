import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../api';
import type { AdminUser, Role } from '../types';

interface EditForm {
  username: string;
  email: string;
  password: string;
  role: Role;
}

function EditUserRow({
  form,
  saving,
  error,
  onChange,
  onRoleChange,
  onSave,
  onCancel,
}: Readonly<{
  form: EditForm;
  saving: boolean;
  error: string;
  onChange: (field: keyof EditForm, value: string) => void;
  onRoleChange: (role: Role) => void;
  onSave: () => void;
  onCancel: () => void;
}>) {
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="edit-username" className="label text-xs">Username</label>
          <input
            id="edit-username"
            className="input"
            value={form.username}
            onChange={(e) => onChange('username', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="edit-email" className="label text-xs">Email</label>
          <input
            id="edit-email"
            className="input"
            type="email"
            value={form.email}
            onChange={(e) => onChange('email', e.target.value)}
          />
        </div>
      </div>
      <div>
        <label htmlFor="edit-password" className="label text-xs">
          New password (leave blank to keep)
        </label>
        <input
          id="edit-password"
          className="input"
          type="password"
          value={form.password}
          placeholder="At least 6 characters"
          onChange={(e) => onChange('password', e.target.value)}
        />
      </div>
      <div>
        <p className="label text-xs">Role</p>
        <div className="flex gap-2">
          {(['user', 'admin'] as Role[]).map((r) => (
            <button
              type="button"
              key={r}
              onClick={() => onRoleChange(r)}
              className={`flex-1 rounded-xl border-2 px-3 py-1.5 text-xs font-bold capitalize transition-colors ${
                form.role === r
                  ? 'border-brand-400 bg-brand-50 text-brand-700'
                  : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              {r === 'admin' ? '🛠️ Admin' : '🎓 User'}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-primary flex-1 !py-1.5 text-sm"
          onClick={onSave}
          disabled={saving}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          className="btn-secondary flex-1 !py-1.5 text-sm"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
    </li>
  );
}

function UserRow({ user, onEdit }: Readonly<{ user: AdminUser; onEdit: (u: AdminUser) => void }>) {
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-sm font-extrabold uppercase text-white">
        {user.username.slice(0, 2)}
      </span>
      <span className="font-bold text-slate-800">{user.username}</span>
      <span className={user.role === 'admin' ? 'badge-brand' : 'badge-slate'}>
        {user.role}
      </span>
      {user.email && (
        <span className="text-sm text-slate-400">{user.email}</span>
      )}
      <button
        type="button"
        className="btn-secondary ml-auto !px-3 !py-1 text-xs"
        onClick={() => onEdit(user)}
      >
        Edit
      </button>
    </li>
  );
}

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

  // edit-user state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({ username: '', email: '', password: '', role: 'user' });
  const [editError, setEditError] = useState('');
  const [editSaving, setEditSaving] = useState(false);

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

  function startEdit(u: AdminUser) {
    setEditingId(u.id);
    setEditForm({ username: u.username, email: u.email ?? '', password: '', role: u.role });
    setEditError('');
  }

  function cancelEdit() {
    setEditingId(null);
    setEditError('');
  }

  function handleEditChange(field: keyof EditForm, value: string) {
    setEditForm((f) => ({ ...f, [field]: value }));
  }

  function handleEditRoleChange(r: Role) {
    setEditForm((f) => ({ ...f, role: r }));
  }

  async function saveEdit() {
    if (!editingId) return;
    setEditError('');
    setEditSaving(true);
    try {
      const res = await api<{ user: AdminUser }>(`/api/users/${editingId}`, {
        method: 'PUT',
        body: editForm,
      });
      setUsers((prev) => prev.map((u) => (u.id === editingId ? res.user : u)));
      setEditingId(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update user');
    } finally {
      setEditSaving(false);
    }
  }

  function renderList() {
    if (loading) {
      return (
        <div className="space-y-2">
          {['a', 'b', 'c', 'd'].map((k) => (
            <div key={k} className="skeleton h-14" />
          ))}
        </div>
      );
    }
    if (error) {
      return <p className="text-red-600">{error}</p>;
    }
    return (
      <div className="overflow-hidden rounded-3xl border border-white/70 bg-white/80 shadow-card backdrop-blur-sm">
        <div className="bg-gradient-to-r from-brand-50 to-accent-400/10 px-5 py-3 text-sm font-bold text-slate-500">
          {users.length} user{users.length === 1 ? '' : 's'}
        </div>
        <ul className="divide-y divide-slate-100">
          {users.map((u) =>
            editingId === u.id ? (
              <EditUserRow
                key={u.id}
                form={editForm}
                saving={editSaving}
                error={editError}
                onChange={handleEditChange}
                onRoleChange={handleEditRoleChange}
                onSave={saveEdit}
                onCancel={cancelEdit}
              />
            ) : (
              <UserRow key={u.id} user={u} onEdit={startEdit} />
            )
          )}
        </ul>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">👥 Manage users</h1>
      <p className="mb-6 text-sm font-semibold text-slate-500">
        Create accounts and review existing users.
      </p>

      <div className="grid gap-6 lg:grid-cols-5">
        <form onSubmit={createUser} className="card space-y-4 lg:col-span-2">
          <h2 className="text-lg font-bold text-slate-800">➕ New user</h2>
          <div>
            <label htmlFor="new-username" className="label">Username</label>
            <input
              id="new-username"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="new-email" className="label">Email (optional)</label>
            <input
              id="new-email"
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="new-password" className="label">Password</label>
            <input
              id="new-password"
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              required
            />
          </div>
          <div>
            <p className="label">Role</p>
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

        <div className="lg:col-span-3">{renderList()}</div>
      </div>
    </div>
  );
}
