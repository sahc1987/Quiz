import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import type { AdminUser, Quiz } from '../types';

export default function AssignQuizPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [assigned, setAssigned] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api<{ quiz: Quiz }>(`/api/quizzes/${id}`),
      api<{ users: AdminUser[] }>('/api/users'),
      api<{ userIds: number[] }>(`/api/quizzes/${id}/assignments`),
    ])
      .then(([q, u, a]) => {
        setQuiz(q.quiz);
        setUsers(u.users);
        setAssigned(new Set(a.userIds));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  function toggle(userId: number) {
    setAssigned((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  function setAll(value: boolean) {
    setAssigned(value ? new Set(users.map((u) => u.id)) : new Set());
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api(`/api/quizzes/${id}/assignments`, {
        method: 'PUT',
        body: { userIds: [...assigned] },
      });
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-slate-500">Loading…</p>;
  if (error && !quiz) return <p className="text-red-600">{error}</p>;
  if (!quiz) return null;

  return (
    <div className="max-w-2xl">
      <h1 className="page-title">🎯 Assign quiz</h1>
      <p className="mt-1 font-semibold text-slate-500">
        Choose which users can see and take{' '}
        <span className="text-brand-700">{quiz.title}</span>.
      </p>

      <div className="card mt-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm text-slate-500">
            {assigned.size} of {users.length} selected
          </span>
          <div className="flex gap-3 text-sm">
            <button
              className="font-medium text-brand-600 hover:underline"
              onClick={() => setAll(true)}
            >
              Select all
            </button>
            <button
              className="font-medium text-slate-500 hover:underline"
              onClick={() => setAll(false)}
            >
              Clear
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {users.map((u) => {
            const on = assigned.has(u.id);
            return (
              <label
                key={u.id}
                className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2.5 transition-colors ${
                  on
                    ? 'border-brand-300 bg-brand-50'
                    : 'border-transparent hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand-600"
                  checked={on}
                  onChange={() => toggle(u.id)}
                />
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-accent-500 text-sm font-extrabold uppercase text-white">
                  {u.username.slice(0, 2)}
                </span>
                <span className="font-bold text-slate-800">{u.username}</span>
                <span
                  className={u.role === 'admin' ? 'badge-brand' : 'badge-slate'}
                >
                  {u.role}
                </span>
                {u.email && (
                  <span className="ml-auto text-sm text-slate-400">{u.email}</span>
                )}
              </label>
            );
          })}
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-6 flex gap-3">
        <button className="btn-primary" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save assignments'}
        </button>
        <button className="btn-secondary" onClick={() => navigate('/admin')}>
          Cancel
        </button>
      </div>
    </div>
  );
}
