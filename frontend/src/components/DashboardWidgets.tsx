import { useEffect, useMemo, useState, type ComponentType, type ReactNode, type SVGProps } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, CrownIcon } from './icons';
import type { Attempt, QuizSummary } from '../types';
import {
  addDays,
  addMonths,
  dayInZone,
  dayKey,
  formatDateTime,
  formatDay,
  useTimeZone,
  weekdayOf,
  type Day,
} from '../time';

// Podium card gradients (1st, 2nd, 3rd), dark enough to carry white text.
const RANK_COLORS = ['#6b58b5', '#2f9e50', '#c08400'];
const RANK_DARK = ['#4a3a86', '#1f7a3c', '#8f6200'];
const RANK_LABELS = ['1st place', '2nd place', '3rd place'];
// Gold, silver, bronze medal badges on the avatars.
const MEDALS = ['#fcd34d', '#e2e8f0', '#f0b27a'];

export function Panel({
  title,
  action,
  children,
  className = '',
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`card flex min-w-0 flex-col ${className}`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="panel-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

// `color` is a 6-digit hex; appending two hex digits gives a translucent tint.
const tint = (color: string, alpha: string) => `${color}${alpha}`;

export function StatCard({
  label,
  value,
  color,
  icon: Ico,
  sub,
  footer,
}: {
  label: string;
  value: ReactNode;
  color: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  sub?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-100 bg-white p-5 shadow-card transition duration-200 hover:-translate-y-0.5 hover:shadow-lg">
      {/* decorative corner blobs */}
      <span
        aria-hidden="true"
        className="absolute -right-10 -top-10 h-32 w-32 rounded-full transition-transform duration-300 group-hover:scale-110"
        style={{ backgroundColor: tint(color, '12') }}
      />
      <span
        aria-hidden="true"
        className="absolute -right-3 -top-12 h-20 w-20 rounded-full"
        style={{ backgroundColor: tint(color, '1c') }}
      />

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-1 text-3xl font-semibold leading-tight text-slate-800">{value}</p>
        </div>
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
          style={{ backgroundColor: color, boxShadow: `0 8px 16px -6px ${tint(color, '99')}` }}
        >
          <Ico className="h-5 w-5" />
        </span>
      </div>
      {sub && <p className="relative mt-1 truncate text-xs text-slate-500">{sub}</p>}
      {footer && <div className="relative mt-auto pt-4">{footer}</div>}

      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: color }} />
    </div>
  );
}

/** Thin progress bar with a caption, for a stat card footer. */
export function StatProgress({ pct, color, caption }: { pct: number; color: string; caption: ReactNode }) {
  const clamped = Math.min(Math.max(pct, 0), 100);
  return (
    <div>
      <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: tint(color, '26') }}>
        <div className="h-full rounded-full" style={{ width: `${clamped}%`, backgroundColor: color }} />
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500">{caption}</p>
    </div>
  );
}

/** Seven tiny day bars (oldest → today) for a stat card footer. */
export function StatDays({ dates, color, caption }: { dates: string[]; color: string; caption: ReactNode }) {
  const tz = useTimeZone();
  const days = useMemo(() => {
    const today = dayInZone(new Date(), tz);
    const list = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(today, i - 6);
      return { d, key: dayKey(d), n: 0 };
    });
    const byKey = new Map(list.map((x) => [x.key, x]));
    for (const iso of dates) {
      const hit = byKey.get(dayKey(dayInZone(iso, tz)));
      if (hit) hit.n += 1;
    }
    return list;
  }, [dates, tz]);
  const max = Math.max(1, ...days.map((d) => d.n));
  return (
    <div>
      <div className="flex h-8 items-end gap-1">
        {days.map(({ d, key, n }) => {
          const label = `${formatDay(d, { weekday: 'short', month: 'short', day: 'numeric' })}: ${n}`;
          return (
            <div
              key={key}
              title={label}
              aria-label={label}
              className="flex-1 rounded-sm"
              style={{
                height: n ? `${Math.max((n / max) * 100, 12)}%` : '3px',
                backgroundColor: n ? color : tint(color, '33'),
              }}
            />
          );
        })}
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500">{caption}</p>
    </div>
  );
}

// Sequential green ramp for the activity heatmap (light → dark = fewer → more).
const HEAT = [
  { bg: '#d6f1de', fg: 'text-emerald-900' },
  { bg: '#97d8ab', fg: 'text-emerald-950' },
  { bg: '#48b06d', fg: 'text-white' },
  { bg: '#27784a', fg: 'text-white' },
];

function heatLevel(n: number, max: number) {
  return Math.min(HEAT.length - 1, Math.ceil((n / max) * HEAT.length) - 1);
}

/**
 * Month calendar: days shaded by attempt count, purple dots on days a quiz was
 * created, and a detail list for the selected day.
 */
export interface DueItem {
  quizId: number;
  title: string;
  dueAt: string;
  state: 'done' | 'upcoming' | 'soon' | 'overdue' | 'none';
}

const DUE_BADGE: Record<DueItem['state'], [string, string]> = {
  done: ['badge-green', 'Done'],
  upcoming: ['badge-slate', 'To do'],
  soon: ['badge-amber', 'Due soon'],
  overdue: ['badge-red', 'Overdue'],
  none: ['badge-slate', ''],
};

export function AttemptCalendar({
  attempts,
  created = [],
  showUser = false,
  due = [],
}: {
  attempts: Attempt[];
  created?: QuizSummary[];
  showUser?: boolean;
  due?: DueItem[];
}) {
  const tz = useTimeZone();
  const today = dayInZone(new Date(), tz);
  const [month, setMonth] = useState<Day>({ ...today, d: 1 });
  const [selected, setSelected] = useState<Day>(today);

  // "Today" depends on the zone, which can arrive after first render.
  const todayKey = dayKey(today);
  useEffect(() => {
    const [y, m, d] = todayKey.split('-').map(Number);
    setMonth({ y, m, d: 1 });
    setSelected({ y, m, d });
  }, [todayKey]);

  const attemptsByDay = useMemo(() => {
    const m = new Map<string, Attempt[]>();
    for (const a of attempts) {
      const k = dayKey(dayInZone(a.created_at, tz));
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(a);
    }
    return m;
  }, [attempts, tz]);

  const createdByDay = useMemo(() => {
    const m = new Map<string, QuizSummary[]>();
    for (const q of created) {
      const k = dayKey(dayInZone(q.created_at, tz));
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(q);
    }
    return m;
  }, [created, tz]);

  const dueByDay = useMemo(() => {
    const m = new Map<string, DueItem[]>();
    for (const d of due) {
      const k = dayKey(dayInZone(d.dueAt, tz));
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(d);
    }
    return m;
  }, [due, tz]);

  // Scale shading to the busiest day overall so it doesn't shift between months.
  const max = Math.max(1, ...[...attemptsByDay.values()].map((l) => l.length));

  // 6 rows × 7 days starting from the Sunday on/before the 1st.
  const start = addDays(month, -weekdayOf(month));
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));

  const shift = (n: number) => setMonth(addMonths(month, n));
  const navBtn =
    'flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800';

  const selKey = dayKey(selected);
  const dayAttempts = attemptsByDay.get(selKey) ?? [];
  const dayCreated = createdByDay.get(selKey) ?? [];
  const dayDue = dueByDay.get(selKey) ?? [];
  const dayAvg = dayAttempts.length
    ? Math.round(
        dayAttempts.reduce((s, a) => s + (a.score / Math.max(a.total, 1)) * 100, 0) / dayAttempts.length,
      )
    : 0;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" className={navBtn} onClick={() => shift(-1)} aria-label="Previous month">
          <ChevronLeftIcon className="h-4 w-4" />
        </button>
        <p className="text-sm font-semibold text-slate-700">
          {formatDay(month, { month: 'long', year: 'numeric' })}
        </p>
        <button type="button" className={navBtn} onClick={() => shift(1)} aria-label="Next month">
          <ChevronRightIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-1 text-center text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <div key={d} className="py-1 font-medium text-slate-500">
            {d}
          </div>
        ))}
        {cells.map((d) => {
          const k = dayKey(d);
          const inMonth = d.m === month.m;
          const n = attemptsByDay.get(k)?.length ?? 0;
          const made = createdByDay.get(k)?.length ?? 0;
          const dues = dueByDay.get(k) ?? [];
          const dueOpen = dues.filter((x) => x.state !== 'done').length;
          const heat = n ? HEAT[heatLevel(n, max)] : null;
          const isToday = k === todayKey;
          const isSel = k === selKey;
          const label = [
            formatDay(d, { weekday: 'long', month: 'long', day: 'numeric' }),
            n ? `${n} attempt${n === 1 ? '' : 's'}` : 'no attempts',
            made ? `${made} quiz${made === 1 ? '' : 'zes'} created` : '',
            dues.length ? `${dues.length} due${dueOpen ? ` (${dueOpen} not taken)` : ''}` : '',
            isToday ? 'today' : '',
          ]
            .filter(Boolean)
            .join(', ');

          let tone = inMonth ? 'text-slate-700 hover:bg-slate-100' : 'text-slate-300 hover:bg-slate-50';
          if (heat) tone = `font-semibold ${heat.fg} ${inMonth ? '' : 'opacity-40'}`;
          let ring = '';
          if (isSel) ring = 'ring-2 ring-brand-500 ring-offset-2';
          else if (isToday) ring = 'ring-2 ring-dash-amber-soft ring-offset-1';

          return (
            <div key={k} className="flex justify-center">
              <button
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={isSel}
                onClick={() => {
                  setSelected(d);
                  if (!inMonth) setMonth({ ...d, d: 1 });
                }}
                className={`relative flex h-8 w-8 items-center justify-center rounded-full transition ${tone} ${ring}`}
                style={heat ? { backgroundColor: heat.bg } : undefined}
              >
                {String(d.d).padStart(2, '0')}
                {made > 0 && (
                  <span className="absolute -bottom-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-brand-500 ring-2 ring-white" />
                )}
                {dues.length > 0 && (
                  <span
                    className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                      dueOpen ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                  />
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
        <span className="flex items-center gap-1">
          Fewer
          {HEAT.map((h) => (
            <span key={h.bg} className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: h.bg }} />
          ))}
          More attempts
        </span>
        {created.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-brand-500" /> Quiz created
          </span>
        )}
        {due.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Due date
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full ring-2 ring-dash-amber-soft" /> Today
        </span>
      </div>

      {/* Selected day */}
      <div className="mt-4 rounded-lg bg-slate-50 p-3">
        <div className="mb-2 flex items-baseline justify-between gap-2">
          <p className="text-xs font-semibold text-slate-700">
            {formatDay(selected, { weekday: 'long', month: 'short', day: 'numeric' })}
          </p>
          {dayAttempts.length > 0 && (
            <p className="text-[11px] text-slate-500">
              {dayAttempts.length} attempt{dayAttempts.length === 1 ? '' : 's'} · avg {dayAvg}%
            </p>
          )}
        </div>
        {dayDue.length > 0 && (
          <ul className="mb-2 space-y-1.5 border-b border-slate-200/70 pb-2 text-xs">
            {dayDue.map((d) => {
              const [cls, label] = DUE_BADGE[d.state];
              return (
                <li key={d.quizId} className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-[11px] font-medium text-rose-600">
                    {formatDateTime(d.dueAt, tz, { hour: 'numeric', minute: '2-digit' })}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-slate-600">
                    Due: <span className="font-medium text-slate-800">{d.title}</span>
                  </span>
                  <span className={cls}>{label}</span>
                </li>
              );
            })}
          </ul>
        )}
        {dayAttempts.length === 0 && dayCreated.length === 0 && dayDue.length === 0 ? (
          <p className="text-[11px] text-slate-400">Nothing happened on this day.</p>
        ) : dayAttempts.length === 0 && dayCreated.length === 0 ? null : (
          <ul className="max-h-40 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {dayCreated.length > 0 && (
              <li
                className="flex items-center gap-2"
                title={dayCreated.map((q) => q.title).join(', ')}
              >
                <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                <span className="min-w-0 flex-1 truncate text-slate-600">
                  <span className="font-medium text-slate-800">
                    {dayCreated.length === 1 ? '1 quiz' : `${dayCreated.length} quizzes`} created
                  </span>
                  {': '}
                  {dayCreated.map((q) => q.title).join(', ')}
                </span>
              </li>
            )}
            {dayAttempts.map((a) => {
              const p = Math.round((a.score / Math.max(a.total, 1)) * 100);
              return (
                <li key={a.id} className="flex items-center gap-2">
                  <span className="w-14 shrink-0 text-[11px] text-slate-400">
                    {formatDateTime(a.created_at, tz, { hour: 'numeric', minute: '2-digit' })}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-slate-600">
                    {showUser && <span className="font-medium text-slate-800">{a.username} · </span>}
                    {a.quiz_title}
                  </span>
                  <span className={p >= 50 ? 'badge-green' : 'badge-red'}>{p}%</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

export interface TopicStat {
  topic: string;
  avg: number; // 0–100, mean of per-attempt percentages
  best: number; // 0–100, best single attempt
  attempts: number;
}

/** Three headline tiles above the topic chart: overall, strongest, weakest. */
export function TopicSummary({ data, overall, attempts }: { data: TopicStat[]; overall: number; attempts: number }) {
  if (data.length === 0) return null;
  // data is sorted best-first
  const strongest = data[0];
  const weakest = data[data.length - 1];
  const tiles = [
    { label: 'Overall', value: `${overall}%`, sub: `${attempts} attempt${attempts === 1 ? '' : 's'}`, tone: 'bg-brand-50 text-brand-700' },
    { label: 'Strongest', value: strongest.topic, sub: `${strongest.avg}% average`, tone: 'bg-emerald-50 text-emerald-700' },
    {
      label: 'Needs work',
      value: data.length > 1 ? weakest.topic : '—',
      sub: data.length > 1 ? `${weakest.avg}% average` : 'Try more topics',
      tone: 'bg-amber-50 text-amber-800',
    },
  ];
  return (
    <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
      {tiles.map((t) => (
        <div key={t.label} className={`min-w-0 rounded-lg px-2.5 py-2.5 sm:px-3.5 sm:py-3 ${t.tone}`}>
          <p className="truncate text-[9px] font-medium uppercase tracking-wider opacity-80 sm:text-[10px]">{t.label}</p>
          <p className="mt-0.5 truncate text-sm font-semibold leading-tight sm:text-lg" title={t.value}>
            {t.value}
          </p>
          <p className="truncate text-[10px] opacity-80 sm:text-[11px]">{t.sub}</p>
        </div>
      ))}
    </div>
  );
}

/**
 * Horizontal bars: average score per topic, every topic shown, best first,
 * with a tick marking the best single attempt. Bar length is width-as-percent
 * of a fixed track, so length is exact at any value.
 */
export function TopicChart({ data }: { data: TopicStat[] }) {
  if (data.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-400">No attempts yet.</p>;
  }
  const ticks = [0, 25, 50, 75, 100];
  const cols = 'grid grid-cols-[6.5rem_1fr_3rem] items-center gap-3 sm:grid-cols-[9rem_1fr_3.5rem]';
  return (
    <div>
      <ul className="max-h-[26rem] space-y-3.5 overflow-y-auto pr-1">
        {data.map((d) => {
          const label = `${d.topic}: ${d.avg}% average, best ${d.best}%, over ${d.attempts} attempt${d.attempts === 1 ? '' : 's'}`;
          return (
            <li key={d.topic} title={label} aria-label={label} className={cols}>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-700">{d.topic}</p>
                <p className="text-[10px] text-slate-400">
                  {d.attempts} attempt{d.attempts === 1 ? '' : 's'} · best {d.best}%
                </p>
              </div>
              <div className="relative h-3.5 rounded-sm bg-slate-100">
                {ticks.slice(1, -1).map((t) => (
                  <span key={t} className="absolute inset-y-0 w-px bg-white" style={{ left: `${t}%` }} />
                ))}
                <div className="relative h-full rounded-r bg-dash-purple" style={{ width: `${d.avg}%` }} />
                {/* best-attempt marker */}
                <span
                  className="absolute -top-1 h-[1.375rem] w-0.5 -translate-x-1/2 rounded-full bg-slate-800"
                  style={{ left: `${Math.min(Math.max(d.best, 0.5), 99.5)}%` }}
                />
              </div>
              <span className="text-right text-sm font-semibold text-slate-700">{d.avg}%</span>
            </li>
          );
        })}
      </ul>
      <div className={`mt-2 ${cols}`}>
        <span />
        <div className="relative h-3 text-[10px] text-slate-400">
          {ticks.map((t) => (
            <span
              key={t}
              className={`absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full ${
                t % 50 ? 'hidden sm:inline' : ''
              }`}
              style={{ left: `${t}%` }}
            >
              {t}%
            </span>
          ))}
        </div>
        <span />
      </div>
      <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-dash-purple" /> Average
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-0.5 rounded-full bg-slate-800" /> Best attempt
        </span>
      </div>
    </div>
  );
}

/** Column per recent attempt (oldest → newest), with a dashed 50% pass line. */
export function RecentScores({ attempts, limit = 10 }: { attempts: Attempt[]; limit?: number }) {
  const tz = useTimeZone();
  // attempts arrive newest first
  const recent = attempts.slice(0, limit).reverse();
  if (recent.length === 0) return null;
  const passed = recent.filter((a) => a.score / Math.max(a.total, 1) >= 0.5).length;
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">Last {recent.length} attempts</p>
        <p className="text-[11px] text-slate-500">
          {passed} of {recent.length} passed
        </p>
      </div>
      <div className="relative flex h-24 items-end gap-1.5 border-b border-slate-200">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 border-t border-dashed border-slate-300"
          style={{ bottom: '50%' }}
        />
        <span className="absolute right-0 mb-0.5 bg-white pl-1 text-[10px] leading-none text-slate-400" style={{ bottom: "50%" }}>
          50%
        </span>
        {recent.map((a) => {
          const p = Math.round((a.score / Math.max(a.total, 1)) * 100);
          const label = `${a.quiz_title}: ${p}% on ${formatDateTime(a.created_at, tz)}`;
          return (
            <div
              key={a.id}
              title={label}
              aria-label={label}
              className={`relative flex-1 rounded-t ${p >= 50 ? 'bg-emerald-500' : 'bg-rose-400'}`}
              style={{ height: p ? `${p}%` : '3px' }}
            />
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-slate-400">
        <span>Oldest</span>
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Passed
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-sm bg-rose-400" /> Below 50%
          </span>
        </span>
        <span>Newest</span>
      </div>
    </div>
  );
}

export interface Scorer {
  key: string | number;
  name: string;
  sub: string;
  pct: number;
  stats: { label: string; value: string }[];
}

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/** Podium for the top three (1st raised in the middle) plus a ranked list of the rest. */
export function TopScorers({ items, restLimit = 5 }: { items: Scorer[]; restLimit?: number }) {
  if (items.length === 0) {
    return <p className="py-10 text-center text-sm text-slate-400">No scores yet.</p>;
  }
  const podium = items.slice(0, 3);
  const rest = items.slice(3, 3 + restLimit);
  // Desktop order puts 1st in the middle: 2nd · 1st · 3rd. Mobile keeps rank order.
  const desktopOrder = ['sm:order-2', 'sm:order-1', 'sm:order-3'];

  return (
    <div>
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3">
        {podium.map((s, i) => {
          const color = RANK_COLORS[i];
          const first = i === 0;
          return (
            <div
              key={s.key}
              className={`relative flex flex-col items-center overflow-hidden rounded-xl px-4 pb-4 text-center text-white shadow-card ${
                first ? 'pt-7 sm:min-h-[17rem]' : 'pt-5 sm:min-h-[15rem]'
              } ${desktopOrder[i]}`}
              style={{ background: `linear-gradient(160deg, ${color} 0%, ${RANK_DARK[i]} 100%)` }}
            >
              {/* decorative rings */}
              <span aria-hidden="true" className="absolute -right-8 -top-8 h-24 w-24 rounded-full border-[10px] border-white/10" />
              <span aria-hidden="true" className="absolute -bottom-10 -left-6 h-24 w-24 rounded-full bg-white/5" />

              <span className="absolute left-3 top-3 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                {RANK_LABELS[i]}
              </span>

              {first && <CrownIcon className="-mb-1 h-6 w-6 text-amber-200" />}
              <span className="relative mt-1">
                <span
                  className={`flex items-center justify-center rounded-full bg-white/20 font-semibold uppercase ring-4 ring-white/40 ${
                    first ? 'h-16 w-16 text-2xl' : 'h-12 w-12 text-lg'
                  }`}
                >
                  {s.name[0]}
                </span>
                <span
                  className="absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-slate-900 ring-2 ring-white"
                  style={{ backgroundColor: MEDALS[i] }}
                  aria-hidden="true"
                >
                  {i + 1}
                </span>
              </span>

              <p className="mt-3 w-full truncate text-sm font-semibold">{s.name}</p>
              <p className="w-full truncate text-[11px] text-white/80">{s.sub}</p>

              <p className={`mt-2 font-bold leading-none ${first ? 'text-3xl' : 'text-2xl'}`}>
                {s.pct.toFixed(1)}
                <span className="text-base font-semibold">%</span>
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(s.pct, 100)}%` }} />
              </div>

              <div className="mt-auto w-full pt-4">
                <dl className="grid grid-cols-3 divide-x divide-white/20 rounded-lg bg-black/10 text-center">
                  {s.stats.slice(0, 3).map((st) => (
                    <div key={st.label} className="px-1 py-1.5">
                      <dt className="truncate text-[9px] uppercase tracking-wider text-white/75">{st.label}</dt>
                      <dd className="truncate text-xs font-semibold">{st.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          );
        })}
      </div>

      {rest.length > 0 && (
        <ol className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-100">
          {rest.map((s, i) => (
            <li key={s.key} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-8 shrink-0 text-xs font-semibold text-slate-400">{ordinal(i + 4)}</span>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold uppercase text-brand-600">
                {s.name[0]}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-sm font-medium text-slate-700">{s.name}</p>
                  <p className="shrink-0 text-sm font-semibold text-slate-800">{s.pct.toFixed(1)}%</p>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-400" style={{ width: `${Math.min(s.pct, 100)}%` }} />
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">{s.sub}</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export interface ActivityItem {
  id: number;
  title: string;
  body: string;
  date: string;
}

export function ActivityList({ items }: { items: ActivityItem[] }) {
  const tz = useTimeZone();
  if (items.length === 0) {
    return <p className="py-6 text-center text-sm text-slate-400">No activity yet.</p>;
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((a) => (
        <li key={a.id} className="py-3 first:pt-0 last:pb-0">
          <p className="text-sm font-semibold text-slate-700">{a.title}</p>
          <p className="text-[11px] text-slate-400">
            {formatDateTime(a.date, tz, {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            })}
          </p>
          <p className="mt-1 text-xs text-slate-500">{a.body}</p>
        </li>
      ))}
    </ul>
  );
}
