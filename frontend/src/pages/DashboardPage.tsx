import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import type { AdminUser, Attempt, QuizSummary } from "../types";
import { formatDateTime, useTimeZone } from "../time";
import {
  ActivityList,
  AttemptCalendar,
  Panel,
  StatCard,
  StatDays,
  StatProgress,
  TopScorers,
  RecentScores,
  TopicChart,
  TopicSummary,
  type ActivityItem,
  type Scorer,
  type TopicStat,
} from "../components/DashboardWidgets";
import {
  BookIcon,
  CalendarIcon,
  ChartIcon,
  CheckCircleIcon,
  ClockIcon,
  PlusIcon,
  StarIcon,
  UsersIcon,
} from "../components/icons";

function pct(score: number, total: number) {
  return Math.round((score / Math.max(total, 1)) * 100);
}

function exactPct(score: number, total: number) {
  return (score / Math.max(total, 1)) * 100;
}

type DueState = "none" | "done" | "upcoming" | "soon" | "overdue";

// A deadline is met by any attempt made since the quiz was (re)assigned.
function dueState(q: QuizSummary, list: Attempt[] | undefined, now = Date.now()): DueState {
  if (!q.due_at) return "none";
  const since = q.assigned_at ? new Date(q.assigned_at).getTime() : 0;
  if (list?.some((a) => new Date(a.created_at).getTime() >= since)) return "done";
  const left = new Date(q.due_at).getTime() - now;
  if (left <= 0) return "overdue";
  return left <= 24 * 60 * 60 * 1000 ? "soon" : "upcoming";
}

const dueFormat: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
};

function formatDuration(s: number | null) {
  if (s == null) return null;
  const m = Math.floor(s / 60);
  return m ? `${m}m ${s % 60}s` : `${s}s`;
}

const STAT_COLORS = {
  coral: "#f07470",
  purple: "#6b58b5",
  amber: "#e0a600",
  green: "#2fa855",
};

export default function DashboardPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const tz = useTimeZone();
  const [params] = useSearchParams();
  const search = (params.get("q") ?? "").trim().toLowerCase();

  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    const load = isAdmin
      ? Promise.all([
          api<{ quizzes: QuizSummary[] }>("/api/quizzes"),
          api<{ attempts: Attempt[] }>("/api/attempts"),
          api<{ users: AdminUser[] }>("/api/users"),
        ]).then(([q, a, u]) => {
          setQuizzes(q.quizzes);
          setAttempts(a.attempts);
          setUsers(u.users);
        })
      : Promise.all([
          api<{ quizzes: QuizSummary[] }>("/api/quizzes"),
          api<{ attempts: Attempt[] }>("/api/attempts/me"),
        ]).then(([q, a]) => {
          setQuizzes(q.quizzes);
          setAttempts(a.attempts);
        });
    load.catch((err) => setError(err.message)).finally(() => setLoading(false));
  }, [isAdmin]);

  // Group attempts by quiz so we can show status + best score.
  const attemptsByQuiz = useMemo(() => {
    const map = new Map<number, Attempt[]>();
    for (const a of attempts) {
      if (!map.has(a.quiz_id)) map.set(a.quiz_id, []);
      map.get(a.quiz_id)!.push(a);
    }
    return map;
  }, [attempts]);

  // Mean of per-attempt percentages for every topic, best first. The topic
  // comes with each attempt, so quizzes no longer assigned still count.
  const topicStats = useMemo<TopicStat[]>(() => {
    const agg = new Map<string, { sum: number; n: number; best: number }>();
    for (const a of attempts) {
      const t = a.quiz_topic || "General";
      const p = exactPct(a.score, a.total);
      const cur = agg.get(t) ?? { sum: 0, n: 0, best: 0 };
      cur.sum += p;
      cur.n += 1;
      cur.best = Math.max(cur.best, p);
      agg.set(t, cur);
    }
    return [...agg.entries()]
      .map(([topic, { sum, n, best }]) => ({
        topic,
        avg: Math.round(sum / n),
        best: Math.round(best),
        attempts: n,
      }))
      .sort((a, b) => b.avg - a.avg || a.topic.localeCompare(b.topic));
  }, [attempts]);

  // Learner tip: the still-assigned quiz with the lowest average in their weakest topic.
  const practice = useMemo(() => {
    if (isAdmin || topicStats.length < 2) return null;
    const weakest = topicStats[topicStats.length - 1].topic;
    const assigned = new Set(quizzes.map((q) => q.id));
    let pick: { id: number; title: string; avg: number } | null = null;
    for (const [quizId, list] of attemptsByQuiz) {
      if (!assigned.has(quizId) || (list[0].quiz_topic || "General") !== weakest) continue;
      const avg = list.reduce((s, a) => s + exactPct(a.score, a.total), 0) / list.length;
      if (!pick || avg < pick.avg) pick = { id: quizId, title: list[0].quiz_title, avg };
    }
    return pick && { ...pick, topic: weakest };
  }, [isAdmin, topicStats, quizzes, attemptsByQuiz]);

  // Admin: users ranked by average score. User: their quizzes ranked by best
  // score. Ties go to whoever has more attempts, then alphabetically.
  const scorers = useMemo<Scorer[]>(() => {
    const byRank = (a: Scorer & { n: number }, b: Scorer & { n: number }) =>
      b.pct - a.pct || b.n - a.n || a.name.localeCompare(b.name);
    const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

    if (isAdmin) {
      const byUser = new Map<string, Attempt[]>();
      for (const a of attempts) {
        const name = a.username ?? "unknown";
        if (!byUser.has(name)) byUser.set(name, []);
        byUser.get(name)!.push(a);
      }
      return [...byUser.entries()]
        .map(([name, list]) => {
          const scores = list.map((a) => exactPct(a.score, a.total));
          const n = list.length;
          return {
            key: name,
            name,
            n,
            sub: plural(n, "attempt"),
            pct: scores.reduce((s, x) => s + x, 0) / n,
            stats: [
              { label: "Quizzes", value: String(new Set(list.map((a) => a.quiz_id)).size) },
              { label: "Best", value: `${Math.round(Math.max(...scores))}%` },
              { label: "Passed", value: `${scores.filter((x) => x >= 50).length}/${n}` },
            ],
          };
        })
        .sort(byRank);
    }
    return [...attemptsByQuiz.entries()]
      .map(([quizId, list]) => {
        // list is newest first
        const scores = list.map((a) => exactPct(a.score, a.total));
        const n = list.length;
        return {
          key: quizId,
          name: list[0].quiz_title,
          n,
          sub: list[0].quiz_topic || "General",
          pct: Math.max(...scores),
          stats: [
            { label: "Tries", value: String(n) },
            { label: "Latest", value: `${Math.round(scores[0])}%` },
            { label: "Avg", value: `${Math.round(scores.reduce((s, x) => s + x, 0) / n)}%` },
          ],
        };
      })
      .sort(byRank);
  }, [isAdmin, attempts, attemptsByQuiz]);

  const activity = useMemo<ActivityItem[]>(
    () =>
      attempts.slice(0, 4).map((a) => {
        const p = pct(a.score, a.total);
        const time = formatDuration(a.time_taken_seconds);
        return {
          id: a.id,
          title: a.quiz_title,
          date: a.created_at,
          body: `${isAdmin ? a.username : "You"} scored ${p}% — ${a.score} of ${a.total} correct${
            time ? ` in ${time}` : ""
          }.`,
        };
      }),
    [attempts, isAdmin],
  );

  const visibleQuizzes = useMemo(
    () =>
      search
        ? quizzes.filter((q) =>
            `${q.title} ${q.topic} ${q.description ?? ""}`.toLowerCase().includes(search),
          )
        : quizzes,
    [quizzes, search],
  );

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="skeleton h-40" />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-5">
          <div className="skeleton h-80 lg:col-span-2" />
          <div className="skeleton h-80 lg:col-span-3" />
        </div>
      </div>
    );
  }
  if (error) return <p className="text-red-600">{error}</p>;

  const completed = quizzes.filter((q) => attemptsByQuiz.has(q.id));
  const avgAll = attempts.length
    ? Math.round(attempts.reduce((s, a) => s + exactPct(a.score, a.total), 0) / attempts.length)
    : 0;
  const bestPercents = completed.map((q) =>
    Math.max(...attemptsByQuiz.get(q.id)!.map((a) => pct(a.score, a.total))),
  );
  const avgBest = bestPercents.length
    ? Math.round(bestPercents.reduce((s, n) => s + n, 0) / bestPercents.length)
    : 0;

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);
  const attemptDates = attempts.map((a) => a.created_at);
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const thisWeek = attempts.filter((a) => new Date(a.created_at).getTime() >= weekAgo).length;
  const passed = attempts.filter((a) => exactPct(a.score, a.total) >= 50).length;
  const topicCount = new Set(quizzes.map((q) => q.topic || "General")).size;

  let stats;
  if (isAdmin) {
    const published = quizzes.filter((q) => q.is_published).length;
    const learners = users.filter((u) => u.role === "user");
    const activeIds = new Set(attempts.map((a) => a.user_id));
    const active = learners.filter((u) => activeIds.has(u.id)).length;
    stats = [
      {
        label: "Quizzes",
        value: quizzes.length,
        color: STAT_COLORS.coral,
        icon: BookIcon,
        sub: `${published} published · ${quizzes.length - published} draft`,
        footer: (
          <StatProgress
            pct={share(published, quizzes.length)}
            color={STAT_COLORS.coral}
            caption={`${share(published, quizzes.length)}% live · ${plural(topicCount, "topic")}`}
          />
        ),
      },
      {
        label: "Users",
        value: users.length,
        color: STAT_COLORS.purple,
        icon: UsersIcon,
        sub: `${plural(learners.length, "learner")} · ${plural(users.length - learners.length, "admin")}`,
        footer: (
          <StatProgress
            pct={share(active, learners.length)}
            color={STAT_COLORS.purple}
            caption={`${active} of ${learners.length} learners have taken a quiz`}
          />
        ),
      },
      {
        label: "Attempts",
        value: attempts.length,
        color: STAT_COLORS.amber,
        icon: ChartIcon,
        sub: `${thisWeek} in the last 7 days`,
        footer: <StatDays dates={attemptDates} color={STAT_COLORS.amber} caption="Daily attempts, last 7 days" />,
      },
      {
        label: "Avg. score",
        value: `${avgAll}%`,
        color: STAT_COLORS.green,
        icon: StarIcon,
        sub: `${share(passed, attempts.length)}% of attempts scored 50%+`,
        footer: (
          <StatProgress pct={avgAll} color={STAT_COLORS.green} caption={`Across ${plural(attempts.length, "attempt")}`} />
        ),
      },
    ];
  } else {
    // Earliest deadline first; quizzes without one after.
    const todo = quizzes
      .filter((q) => !attemptsByQuiz.has(q.id))
      .sort((a, b) => (a.due_at ? Date.parse(a.due_at) : Infinity) - (b.due_at ? Date.parse(b.due_at) : Infinity));
    const overdue = quizzes.filter((q) => dueState(q, attemptsByQuiz.get(q.id)) === "overdue").length;
    const best = Math.max(0, ...attempts.map((a) => pct(a.score, a.total)));
    stats = [
      {
        label: "Assigned",
        value: quizzes.length,
        color: STAT_COLORS.coral,
        icon: BookIcon,
        sub: `Across ${plural(topicCount, "topic")}`,
        footer: (
          <StatProgress
            pct={share(completed.length, quizzes.length)}
            color={STAT_COLORS.coral}
            caption={`${share(completed.length, quizzes.length)}% complete`}
          />
        ),
      },
      {
        label: "Completed",
        value: completed.length,
        color: STAT_COLORS.purple,
        icon: CheckCircleIcon,
        sub: `${plural(attempts.length, "attempt")} in total`,
        footer: <StatDays dates={attemptDates} color={STAT_COLORS.purple} caption="Your attempts, last 7 days" />,
      },
      {
        label: "To do",
        value: todo.length,
        color: STAT_COLORS.amber,
        icon: ClockIcon,
        sub: overdue ? `${overdue} overdue` : `${todo.filter((q) => q.due_at).length} with a due date`,
        footer: (
          <p className="truncate text-[11px] text-slate-500">
            {todo.length ? (
              <>
                Next:{" "}
                <Link to={`/quizzes/${todo[0].id}`} className="font-medium text-brand-600 hover:underline">
                  {todo[0].title}
                </Link>
                {todo[0].due_at && <> · due {formatDateTime(todo[0].due_at, tz, { month: "short", day: "numeric" })}</>}
              </>
            ) : (
              "All caught up 🎉"
            )}
          </p>
        ),
      },
      {
        label: "Avg. best score",
        value: `${avgBest}%`,
        color: STAT_COLORS.green,
        icon: StarIcon,
        sub: `Top result: ${best}%`,
        footer: (
          <StatProgress pct={avgBest} color={STAT_COLORS.green} caption={`Best attempt on ${completed.length} quiz${completed.length === 1 ? "" : "zes"}`} />
        ),
      },
    ];
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <StatCard key={s.label} {...s} />
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel title="Calendar & Activity" className="lg:col-span-2">
          <AttemptCalendar
            attempts={attempts}
            created={isAdmin ? quizzes : undefined}
            showUser={isAdmin}
            due={
              isAdmin
                ? undefined
                : quizzes
                    .filter((q) => q.due_at)
                    .map((q) => ({
                      quizId: q.id,
                      title: q.title,
                      dueAt: q.due_at!,
                      state: dueState(q, attemptsByQuiz.get(q.id)),
                    }))
            }
          />
        </Panel>
        <Panel
          title="Performance by Topic"
          className="lg:col-span-3"
          action={<span className="panel-hint">Average score per attempt (%)</span>}
        >
          <TopicSummary data={topicStats} overall={avgAll} attempts={attempts.length} />
          <TopicChart data={topicStats} />
          {!isAdmin && attempts.length > 0 && (
            <div className="mt-auto space-y-4 pt-6">
              <RecentScores attempts={attempts} />
              {practice && (
                <div className="flex items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
                  <span className="text-lg" aria-hidden="true">💡</span>
                  <p className="min-w-0 flex-1 text-xs text-amber-900">
                    <span className="font-semibold">{practice.topic}</span> is your weakest topic. Another go at{" "}
                    <span className="font-semibold">{practice.title}</span> (averaging {Math.round(practice.avg)}%) is
                    the quickest win.
                  </p>
                  <Link to={`/quizzes/${practice.id}`} className="btn-primary shrink-0 !px-3 !py-1.5 !text-xs">
                    Practice
                  </Link>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel
          title={isAdmin ? "Recent Activity" : "Recent Results"}
          className="lg:col-span-2"
          action={
            <Link to="/history" className="btn-pill">
              View All
            </Link>
          }
        >
          <ActivityList items={activity} />
        </Panel>
        <Panel
          title={isAdmin ? "Top Scorers" : "Your Best Scores"}
          className="lg:col-span-3"
          action={
            <span className="panel-hint">{isAdmin ? "Average across all attempts" : "Best attempt per quiz"}</span>
          }
        >
          <TopScorers items={scorers} />
        </Panel>
      </div>

      {isAdmin ? (
        <AdminQuizPanel quizzes={visibleQuizzes} search={search} attemptsByQuiz={attemptsByQuiz} />
      ) : (
        <UserQuizPanel quizzes={visibleQuizzes} search={search} attemptsByQuiz={attemptsByQuiz} />
      )}
    </div>
  );
}

interface QuizPanelProps {
  quizzes: QuizSummary[];
  search: string;
  attemptsByQuiz: Map<number, Attempt[]>;
}

function SearchNote({ search, count }: { search: string; count: number }) {
  if (!search) return null;
  return (
    <p className="mb-3 text-xs text-slate-500">
      {count} result{count === 1 ? "" : "s"} for “{search}” ·{" "}
      <Link to="/" className="font-medium text-brand-600 hover:underline">
        Clear
      </Link>
    </p>
  );
}

function AdminQuizPanel({ quizzes, search, attemptsByQuiz }: QuizPanelProps) {
  return (
    <Panel
      title="Quizzes"
      action={
        <div className="flex gap-2">
          <Link to="/admin/users" className="btn-secondary !px-3 !py-1.5 !text-xs">
            Manage users
          </Link>
          <Link to="/admin/quizzes/new" className="btn-primary !px-3 !py-1.5 !text-xs">
            <PlusIcon className="h-3.5 w-3.5" /> New quiz
          </Link>
        </div>
      }
    >
      <SearchNote search={search} count={quizzes.length} />
      {quizzes.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">No quizzes found.</p>
      ) : (
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-y border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-5 py-2.5 font-medium">Title</th>
                <th className="px-5 py-2.5 font-medium">Topic</th>
                <th className="px-5 py-2.5 font-medium">Questions</th>
                <th className="px-5 py-2.5 font-medium">Attempts</th>
                <th className="px-5 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {quizzes.map((q) => (
                <tr key={q.id}>
                  <td className="px-5 py-3 font-medium text-slate-700">{q.title}</td>
                  <td className="px-5 py-3 text-slate-500">{q.topic}</td>
                  <td className="px-5 py-3 text-slate-500">{q.question_count}</td>
                  <td className="px-5 py-3 text-slate-500">{attemptsByQuiz.get(q.id)?.length ?? 0}</td>
                  <td className="px-5 py-3">
                    {q.is_published ? (
                      <span className="badge-green">Published</span>
                    ) : (
                      <span className="badge-slate">Draft</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right text-xs font-medium">
                    <Link to={`/admin/quizzes/${q.id}/edit`} className="text-brand-600 hover:underline">
                      Edit
                    </Link>
                    <Link to={`/admin/quizzes/${q.id}/assign`} className="ml-3 text-brand-600 hover:underline">
                      Assign
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

const DUE_STYLES: Record<Exclude<DueState, "none">, { badge: string; label: string; line: string }> = {
  overdue: { badge: "badge-red", label: "Overdue", line: "text-rose-600" },
  soon: { badge: "badge-amber", label: "Due soon", line: "text-amber-700" },
  upcoming: { badge: "badge-slate", label: "Not started", line: "text-slate-500" },
  done: { badge: "badge-green", label: "Completed", line: "text-slate-400" },
};

function UserQuizPanel({ quizzes, search, attemptsByQuiz }: QuizPanelProps) {
  const tz = useTimeZone();
  // Grouped by topic (alphabetical).
  const byTopic = useMemo(() => {
    const map = new Map<string, QuizSummary[]>();
    for (const q of quizzes) {
      const t = q.topic || "General";
      if (!map.has(t)) map.set(t, []);
      map.get(t)!.push(q);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [quizzes]);

  return (
    <Panel title="Your Quizzes">
      <SearchNote search={search} count={quizzes.length} />
      {quizzes.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          {search ? "No quizzes match your search." : "No quizzes assigned to you yet. Check back later."}
        </p>
      ) : (
        <div className="space-y-5">
          {byTopic.map(([topic, items]) => (
            <section key={topic}>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">{topic}</h3>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((q) => {
                  const list = attemptsByQuiz.get(q.id);
                  const best = list ? Math.max(...list.map((a) => pct(a.score, a.total))) : null;
                  const state = dueState(q, list);
                  const style = state === "none" ? null : DUE_STYLES[state];
                  let badge = <span className="badge-amber shrink-0">Not started</span>;
                  if (style) badge = <span className={`${style.badge} shrink-0`}>{style.label}</span>;
                  else if (list) badge = <span className="badge-green shrink-0">Completed</span>;
                  return (
                    <div
                      key={q.id}
                      className={`flex flex-col rounded-lg border p-4 ${
                        state === "overdue" ? "border-rose-200 bg-rose-50/40" : state === "soon" ? "border-amber-200 bg-amber-50/40" : "border-slate-100"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-800">{q.title}</h4>
                        {badge}
                      </div>
                      {q.due_at && style && (
                        <p className={`mt-1 flex items-center gap-1 text-[11px] font-medium ${style.line}`}>
                          <CalendarIcon className="h-3 w-3" />
                          {state === "overdue" ? "Was due" : "Due"} {formatDateTime(q.due_at, tz, dueFormat)}
                        </p>
                      )}
                      {q.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{q.description}</p>
                      )}
                      <div className="mt-auto flex items-center justify-between pt-3">
                        <span className="text-[11px] text-slate-400">
                          {q.question_count} question{q.question_count === 1 ? "" : "s"}
                          {q.time_limit_seconds > 0 && <> · {Math.round(q.time_limit_seconds / 60)} min</>}
                          {best != null && (
                            <>
                              {" · "}
                              <span className="font-medium text-emerald-600">Best {best}%</span>
                            </>
                          )}
                        </span>
                        <Link to={`/quizzes/${q.id}`} className="btn-primary !px-3 !py-1 !text-xs">
                          {list ? "Retake" : "Start"}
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
    </Panel>
  );
}
