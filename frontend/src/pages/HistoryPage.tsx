import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Attempt } from '../types';
import { formatDateTime, useTimeZone } from '../time';

function fmtTime(seconds: number | null): string {
  if (seconds === null) return '—';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function HistoryPage() {
  const tz = useTimeZone();
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ attempts: Attempt[] }>('/api/attempts/me')
      .then((res) => setAttempts(res.attempts))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p className="text-slate-500">Loading history…</p>;
  if (error) return <p className="text-red-600">{error}</p>;

  return (
    <div>
      <h1 className="page-title mb-1">📊 My quiz history</h1>
      <p className="mb-6 text-sm font-semibold text-slate-500">
        Every quiz you've completed.
      </p>
      {attempts.length === 0 ? (
        <div className="card text-center text-slate-500">
          You haven't taken any quizzes yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-100 bg-white shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-5 py-3.5 font-bold">Quiz</th>
                <th className="px-5 py-3.5 font-bold">Score</th>
                <th className="w-1/3 px-5 py-3.5 font-bold">Result</th>
                <th className="px-5 py-3.5 font-bold">Time taken</th>
                <th className="px-5 py-3.5 font-bold">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.map((a) => {
                const p = Math.round((a.score / Math.max(a.total, 1)) * 100);
                return (
                  <tr key={a.id} className="transition-colors hover:bg-brand-50/40">
                    <td className="px-5 py-3.5 font-bold text-slate-800">
                      {a.quiz_title}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">
                      {a.score} / {a.total}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              p >= 50
                                ? 'bg-gradient-to-r from-emerald-400 to-teal-500'
                                : 'bg-gradient-to-r from-rose-400 to-red-500'
                            }`}
                            style={{ width: `${p}%` }}
                          />
                        </div>
                        <span
                          className={`w-10 text-right text-xs font-bold ${
                            p >= 50 ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {p}%
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-slate-500">
                      {fmtTime(a.time_taken_seconds)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-500">
                      {formatDateTime(a.created_at, tz)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
