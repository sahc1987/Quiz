// Time-zone aware date helpers. Every date shown in the app goes through the
// app-wide zone from Settings (or the viewer's local zone when none is set).
import { useAppSelector } from './hooks';

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The zone dates should be displayed in. */
export function useTimeZone(): string {
  const tz = useAppSelector((s) => s.settings.timeZone);
  return tz ?? browserTimeZone();
}

/** All IANA zones the browser knows (falls back to a short list on old browsers). */
export function allTimeZones(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  const list = intl.supportedValuesOf?.('timeZone') ?? [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Mexico_City',
    'America/Bogota',
    'America/Sao_Paulo',
    'Europe/London',
    'Europe/Madrid',
    'Europe/Berlin',
    'Asia/Kolkata',
    'Asia/Tokyo',
    'Australia/Sydney',
  ];
  return list.includes('UTC') ? list : ['UTC', ...list];
}

/** e.g. "GMT-6" for a zone right now. */
export function zoneOffsetLabel(tz: string, at = new Date()): string {
  // 'shortOffset' postdates the ES2020 lib typings.
  const opts = { timeZone: tz, timeZoneName: 'shortOffset' } as unknown as Intl.DateTimeFormatOptions;
  const part = new Intl.DateTimeFormat('en-US', opts)
    .formatToParts(at)
    .find((p) => p.type === 'timeZoneName');
  return part?.value ?? tz;
}

export function formatDateTime(
  value: Date | string,
  tz: string,
  opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' },
): string {
  return new Date(value).toLocaleString(undefined, { ...opts, timeZone: tz });
}

/** "just now", "5 min. ago", "3 hr. ago", then a zone-formatted date after a week. */
export function formatRelative(value: Date | string, tz: string, now = Date.now()): string {
  const diff = new Date(value).getTime() - now;
  const abs = Math.abs(diff);
  if (abs < 60_000) return 'just now';
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), 'hour');
  if (abs < 7 * 86_400_000) return rtf.format(Math.round(diff / 86_400_000), 'day');
  return formatDateTime(value, tz, { month: 'short', day: 'numeric', year: 'numeric' });
}

// ---- <input type="datetime-local"> in the app zone -------------------------

/** Milliseconds the zone is ahead of UTC at a given instant. */
function zoneOffsetMs(at: Date, tz: string): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const p = Object.fromEntries(f.formatToParts(at).map((x) => [x.type, Number(x.value)]));
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUTC - Math.floor(at.getTime() / 1000) * 1000;
}

/** ISO instant → "YYYY-MM-DDTHH:mm" wall time in `tz`, for an input's value. */
export function toZonedInput(value: Date | string | null | undefined, tz: string): string {
  if (!value) return '';
  const at = new Date(value);
  const wall = new Date(at.getTime() + zoneOffsetMs(at, tz));
  return wall.toISOString().slice(0, 16);
}

/** "YYYY-MM-DDTHH:mm" wall time in `tz` → ISO instant (null for empty input). */
export function fromZonedInput(input: string, tz: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(input);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  // Resolve the offset at the target instant; a second pass handles DST edges.
  let ts = guess - zoneOffsetMs(new Date(guess), tz);
  ts = guess - zoneOffsetMs(new Date(ts), tz);
  return new Date(ts).toISOString();
}

// ---- Calendar days --------------------------------------------------------
// A Day is a plain calendar date (no time, no zone), so grids and "same day"
// checks don't drift when the display zone differs from the browser's.

export interface Day {
  y: number;
  m: number; // 0-based month
  d: number;
}

export const dayKey = (x: Day) => `${x.y}-${x.m}-${x.d}`;

const partsCache = new Map<string, Intl.DateTimeFormat>();

/** The calendar day an instant falls on in the given zone. */
export function dayInZone(value: Date | string, tz: string): Day {
  let f = partsCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric' });
    partsCache.set(tz, f);
  }
  const parts = Object.fromEntries(f.formatToParts(new Date(value)).map((p) => [p.type, p.value]));
  return { y: Number(parts.year), m: Number(parts.month) - 1, d: Number(parts.day) };
}

// Noon UTC keeps the date stable when formatted with timeZone: 'UTC'.
const toUTC = (x: Day) => new Date(Date.UTC(x.y, x.m, x.d, 12));
const fromUTC = (d: Date): Day => ({ y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() });

export const addDays = (x: Day, n: number): Day => fromUTC(new Date(Date.UTC(x.y, x.m, x.d + n, 12)));
export const addMonths = (x: Day, n: number): Day => fromUTC(new Date(Date.UTC(x.y, x.m + n, 1, 12)));
export const weekdayOf = (x: Day) => toUTC(x).getUTCDay();

/** Format a calendar day (weekday/month names etc.) without any zone shift. */
export function formatDay(x: Day, opts: Intl.DateTimeFormatOptions): string {
  return toUTC(x).toLocaleDateString(undefined, { ...opts, timeZone: 'UTC' });
}
