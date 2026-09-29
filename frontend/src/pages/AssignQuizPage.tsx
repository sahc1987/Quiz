import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import type { AdminUser, Quiz } from '../types';
import { fromZonedInput, toZonedInput, useTimeZone, zoneOffsetLabel } from '../time';

interface Assignment {
  userId: number;
  dueAt: string | null;
}

export default function AssignQuizPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const tz = useTimeZone();

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  // userId → due date as a datetime-local value in the app zone ('' = no deadline)
  const [assigned, setAssigned] = useState<Map<number, string>>(new Map());
  const [bulkDue, setBulkDue] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api<{ quiz: Quiz }>(`/api/quizzes/${id}`),
      api<{ users: AdminUser[] }>('/api/users'),
      api<{ assignments: Assignment[] }>(`/api/quizzes/${id}/assignments`),
    ])
      .then(([q, u, a]) => {
        setQuiz(q.quiz);
        setUsers(u.users);
        setAssigned(new Map(a.assignments.map((x) => [x.userId, toZonedInput(x.dueAt, tz)])));
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id, tz]);

  const update = (fn: (next: Map<number, string>) => void) =>
    setAssigned((prev) => {
      const next = new Map(prev);
      fn(next);
      return next;
    });

  function toggle(userId: number) {
    update((m) => (m.has(userId) ? m.delete(userId) : m.set(userId, bulkDue)));
  }

  function setAll(value: boolean) {
    setAssigned(value ? new Map(users.map((u) => [u.id, assigned.get(u.id) ?? bulkDue])) : new Map());
  }

  function applyBulkDue() {
    update((m) => {
      for (const k of m.keys()) m.set(k, bulkDue);
    });
  }

  async function save() {
    setSaving(true);
    setError('');
    try {
      const assignments: Assignment[] = [...assigned].map(([userId, due]) => ({
        userId,
        dueAt: due ? fromZonedInput(due, tz) : null,
      }));
      await api(`/api/quizzes/${id}/assignments`, { method: 'PUT', body: { assignments } });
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

  const nowInput = toZonedInput(new Date(), tz);
  const isPast = (v: string) => !!v && v < nowInput;

  return (
    <div className="max-w-3xl">
      <h1 className="page-title">Assign quiz</h1>
      <p className="mt-1 text-sm text-slate-500">
        Choose who can take <span className="font-semibold text-brand-700">{quiz.title}</span>, and optionally
        when it's due. Learners are notified when they're assigned, 24 hours before the deadline, and if they miss
        it.
      </p>
      {!quiz.is_published && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          This quiz is a draft. Learners won't see it — or get notified — until it's published.
        </p>
      )}

      <div className="card mt-5">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <label htmlFor="bulk-due" className="label !mb-1 !text-xs">
              Due date for everyone selected
            </label>
            <div className="flex gap-2">
              <input
                id="bulk-due"
                type="datetime-local"
                className="input !w-auto !py-2"
                value={bulkDue}
                onChange={(e) => setBulkDue(e.target.value)}
              />
              <button type="button" className="btn-secondary !px-3 !text-xs" onClick={applyBulkDue} disabled={!assigned.size}>
                Apply
              </button>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Times are in {tz.replace(/_/g, ' ')} ({zoneOffsetLabel(tz)}). Leave empty for no deadline.
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-500">
              {assigned.size} of {users.length} selected
            </span>
            <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => setAll(true)}>
              Select all
            </button>
            <button type="button" className="font-medium text-slate-500 hover:underline" onClick={() => setAll(false)}>
              Clear
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          {users.map((u) => {
            const on = assigned.has(u.id);
            const due = assigned.get(u.id) ?? '';
            return (
              <div
                key={u.id}
                className={`flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                  on ? 'border-brand-200 bg-brand-50' : 'border-transparent hover:bg-slate-50'
                }`}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand-600"
                    checked={on}
                    onChange={() => toggle(u.id)}
                  />
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold uppercase text-brand-600">
                    {u.username.slice(0, 2)}
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium text-slate-800">{u.username}</span>
                      <span className={u.role === 'admin' ? 'badge-brand' : 'badge-slate'}>{u.role}</span>
                    </span>
                    {u.email && <span className="block truncate text-xs text-slate-400">{u.email}</span>}
                  </span>
                </label>
                {on && (
                  <div className="flex items-center gap-2">
                    <label className="sr-only" htmlFor={`due-${u.id}`}>
                      Due date for {u.username}
                    </label>
                    <input
                      id={`due-${u.id}`}
                      type="datetime-local"
                      className="input !w-auto !py-1.5 !text-xs"
                      value={due}
                      onChange={(e) => {
                        const v = e.target.value;
                        update((m) => m.set(u.id, v));
                      }}
                    />
                    {due && (
                      <button
                        type="button"
                        className="text-xs text-slate-400 hover:text-rose-600"
                        onClick={() => update((m) => m.set(u.id, ''))}
                      >
                        No deadline
                      </button>
                    )}
                    {isPast(due) && <span className="badge-red">In the past</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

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
