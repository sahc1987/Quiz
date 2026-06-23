import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import type { AdminUser, Attempt, QuizSummary } from "../types";


function pct(score: number, total: number) {
  return Math.round((score / Math.max(total, 1)) * 100);
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [usersCount, setUsersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    if (user?.role === "admin") {
      Promise.all([
        api<{ quizzes: QuizSummary[] }>("/api/quizzes"),
        api<{ users: AdminUser[] }>("/api/users"),
      ])
        .then(([q, u]) => {
          setQuizzes(q.quizzes);
          setUsersCount(u.users.length);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    } else {
      Promise.all([
        api<{ quizzes: QuizSummary[] }>("/api/quizzes"),
        api<{ attempts: Attempt[] }>("/api/attempts/me"),
      ])
        .then(([q, a]) => {
          setQuizzes(q.quizzes);
          setAttempts(a.attempts);
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [user]);

  // Group a user's attempts by quiz so we can show status + best score.
  const attemptsByQuiz = useMemo(() => {
    const map = new Map<number, Attempt[]>();
    for (const a of attempts) {
      if (!map.has(a.quiz_id)) map.set(a.quiz_id, []);
      map.get(a.quiz_id)!.push(a);
    }
    return map;
  }, [attempts]);

  // Assigned quizzes grouped by topic (alphabetical).
  const byTopic = useMemo(() => {
    const map = new Map<string, QuizSummary[]>();
    for (const q of quizzes) {
      const t = q.topic || "General";
      if (!map.has(t)) map.set(t, []);
      map.get(t)!.push(q);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [quizzes]);

  if (loading) {
    return (
      <div className="animate-pulse">
        <div className="skeleton mb-2 h-8 w-64" />
        <div className="skeleton mb-6 h-4 w-80" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-24" />
          ))}
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-28" />
          ))}
        </div>
      </div>
    );
  }
  if (error) return <p className="text-red-600">{error}</p>;

  // Admin view: show management actions instead of assigned quizzes
  if (user?.role === "admin") {
    return (
      <div>
        <h1 className="text-2xl font-bold">
          Welcome{user ? `, ${user.username}` : ""} 👋
        </h1>
        <p className="mb-6 text-sm text-slate-500">
          Admin dashboard — create quizzes, assign quizzes, and manage users.
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="card p-5">
            <p className="text-sm font-semibold text-slate-500">Quizzes</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {quizzes.length}
            </p>
            <div className="mt-4">
              <button
                type="button"
                className="btn-primary"
                onClick={() => navigate("/admin/quizzes")}
              >
                Manage quizzes
              </button>
            </div>
          </div>

          <div className="card p-5">
            <p className="text-sm font-semibold text-slate-500">Users</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">
              {usersCount}
            </p>
            <div className="mt-4">
              <button
                type="button"
                className="btn-primary"
                onClick={() => navigate("/admin/users")}
              >
                Manage users
              </button>
            </div>
          </div>

          <div className="card p-5">
            <p className="text-sm font-semibold text-slate-500">
              Quick actions
            </p>
            <div className="mt-3 flex flex-col gap-3">
              <button
                type="button"
                className="btn-primary"
                onClick={() => navigate("/admin/quizzes/new")}
              >
                + New quiz
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate("/admin/quizzes")}
              >
                Assign quiz
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate("/admin/users")}
              >
                Create user
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const completed = quizzes.filter((q) => attemptsByQuiz.has(q.id));
  const pending = quizzes.length - completed.length;
  const bestPercents = completed.map((q) => {
    const list = attemptsByQuiz.get(q.id)!;
    return Math.max(...list.map((a) => pct(a.score, a.total)));
  });
  const avg = bestPercents.length
    ? Math.round(bestPercents.reduce((s, n) => s + n, 0) / bestPercents.length)
    : 0;

  const stats = [
    {
      label: "Assigned",
      value: quizzes.length,
      emoji: "📚",
      grad: "from-violet-500 to-purple-500",
    },
    {
      label: "Completed",
      value: completed.length,
      emoji: "✅",
      grad: "from-emerald-500 to-teal-500",
    },
    {
      label: "To do",
      value: pending,
      emoji: "⏳",
      grad: "from-amber-500 to-orange-500",
    },
    {
      label: "Avg. best score",
      value: `${avg}%`,
      emoji: "⭐",
      grad: "from-pink-500 to-rose-500",
    },
  ];

  const recent = [...attempts].slice(0, 5);

  return (
    <div>
      <h1 className="text-2xl font-bold">
        Welcome{user ? `, ${user.username}` : ""} 👋
      </h1>
      <p className="mb-6 text-sm text-slate-500">
        Your assigned quizzes and recent results.
      </p>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${s.grad} p-5 text-white shadow-pop`}
          >
            <span className="absolute -right-3 -top-3 text-5xl opacity-25">
              {s.emoji}
            </span>
            <p className="text-xs font-bold uppercase tracking-wide text-white/80">
              {s.label}
            </p>
            <p className="mt-1 font-display text-3xl font-extrabold">
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Assigned quizzes */}
      <h2 className="mb-3 mt-8 text-lg font-semibold text-slate-800">
        Your quizzes
      </h2>
      {quizzes.length === 0 ? (
        <div className="card text-center text-slate-500">
          No quizzes assigned to you yet. Check back later.
        </div>
      ) : (
        <div className="space-y-6">
          {byTopic.map(([topic, items]) => (
            <section key={topic}>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-400">
                {topic}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                {items.map((q) => {
                  const list = attemptsByQuiz.get(q.id);
                  const done = !!list;
                  const best = done
                    ? Math.max(...list.map((a) => pct(a.score, a.total)))
                    : null;
                  return (
                    <div key={q.id} className="card flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="font-semibold text-slate-900">
                          {q.title}
                        </h4>
                        {done ? (
                          <span className="shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                            Completed
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                            Not started
                          </span>
                        )}
                      </div>
                      {q.description && (
                        <p className="mt-1 line-clamp-2 text-sm text-slate-500">
                          {q.description}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-xs text-slate-400">
                          {q.question_count} question
                          {q.question_count === 1 ? "" : "s"}
                          {q.time_limit_seconds > 0 && (
                            <>
                              {" "}
                              · ⏱ {Math.round(q.time_limit_seconds / 60)} min
                            </>
                          )}
                          {done && (
                            <>
                              {" · "}
                              <span className="font-medium text-green-600">
                                Best {best}%
                              </span>
                            </>
                          )}
                        </span>
                        <Link
                          to={`/quizzes/${q.id}`}
                          className="btn-primary !px-3 !py-1.5"
                        >
                          {done ? "Retake" : "Start"}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Recent results */}
      <div className="mb-3 mt-8 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-slate-800">Recent results</h2>
        <Link
          to="/history"
          className="text-sm font-medium text-brand-600 hover:underline"
        >
          View all →
        </Link>
      </div>
      {recent.length === 0 ? (
        <div className="card text-center text-slate-500">
          You haven't finished any quizzes yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Quiz</th>
                <th className="px-4 py-3 font-medium">Score</th>
                <th className="px-4 py-3 font-medium">Result</th>
                <th className="px-4 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recent.map((a) => {
                const p = pct(a.score, a.total);
                return (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-medium text-slate-800">
                      {a.quiz_title}
                    </td>
                    <td className="px-4 py-3">
                      {a.score} / {a.total}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          p >= 50
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {p}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {new Date(a.created_at).toLocaleString()}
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
