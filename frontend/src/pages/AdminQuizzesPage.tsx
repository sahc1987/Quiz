import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { QuizSummary } from '../types';

export default function AdminQuizzesPage() {
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  function load() {
    setLoading(true);
    api<{ quizzes: QuizSummary[] }>('/api/quizzes')
      .then((res) => setQuizzes(res.quizzes))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function remove(id: number, title: string) {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
    try {
      await api(`/api/quizzes/${id}`, { method: 'DELETE' });
      setQuizzes((qs) => qs.filter((q) => q.id !== id));
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="page-title">⚙️ Manage quizzes</h1>
          <p className="text-sm font-semibold text-slate-500">
            Create, edit, assign, and publish your quizzes.
          </p>
        </div>
        <Link to="/admin/quizzes/new" className="btn-primary">
          + New quiz
        </Link>
      </div>

      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : error ? (
        <p className="text-red-600">{error}</p>
      ) : quizzes.length === 0 ? (
        <div className="card text-center text-slate-500">
          No quizzes yet. Create your first one.
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-white/70 bg-white/80 shadow-card backdrop-blur-sm">
          <table className="w-full text-sm">
            <thead className="bg-gradient-to-r from-brand-50 to-accent-400/10 text-left text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-bold">Title</th>
                <th className="px-5 py-3.5 font-bold">Topic</th>
                <th className="px-5 py-3.5 font-bold">Questions</th>
                <th className="px-5 py-3.5 font-bold">Assigned to</th>
                <th className="px-5 py-3.5 font-bold">Status</th>
                <th className="px-5 py-3.5 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quizzes.map((q) => (
                <tr key={q.id} className="transition-colors hover:bg-brand-50/40">
                  <td className="px-5 py-3.5 font-bold text-slate-800">{q.title}</td>
                  <td className="px-5 py-3.5">
                    <span className="badge-slate">{q.topic}</span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{q.question_count}</td>
                  <td className="px-5 py-3.5">
                    {q.assignee_count ? (
                      <span className="badge-brand">
                        👥 {q.assignee_count} user{q.assignee_count === 1 ? '' : 's'}
                      </span>
                    ) : (
                      <span className="text-slate-400">nobody</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    {q.is_published ? (
                      <span className="badge-green">● Published</span>
                    ) : (
                      <span className="badge-amber">● Draft</span>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-2">
                      <Link
                        to={`/admin/quizzes/${q.id}/assign`}
                        className="btn-secondary !px-3 !py-1.5"
                      >
                        Assign
                      </Link>
                      <Link
                        to={`/admin/quizzes/${q.id}/edit`}
                        className="btn-secondary !px-3 !py-1.5"
                      >
                        Edit
                      </Link>
                      <button
                        className="btn-danger !px-3 !py-1.5"
                        onClick={() => remove(q.id, q.title)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
