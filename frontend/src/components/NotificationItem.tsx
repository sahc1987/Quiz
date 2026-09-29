import type { ReactNode } from 'react';
import { describeNotification } from '../notificationContent';
import { formatDateTime, formatRelative, useTimeZone } from '../time';
import type { AppNotification } from '../types';

/** One notification row: icon chip, title, message, age and unread dot. */
export default function NotificationItem({
  n,
  onOpen,
  actions,
  compact = false,
}: {
  n: AppNotification;
  onOpen: (n: AppNotification, link: string | null) => void;
  actions?: ReactNode;
  compact?: boolean;
}) {
  const tz = useTimeZone();
  const v = describeNotification(n, tz);
  const unread = !n.read_at;
  const Ico = v.icon;

  return (
    <div
      className={`group relative flex gap-3 transition-colors ${compact ? 'px-4 py-3' : 'px-5 py-4'} ${
        unread ? 'bg-brand-50/60' : 'bg-white'
      } hover:bg-slate-50`}
    >
      <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${v.tone}`}>
        <Ico className="h-4 w-4" />
      </span>
      <button
        type="button"
        onClick={() => onOpen(n, v.link)}
        className="min-w-0 flex-1 text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-brand-400"
      >
        <span className="flex items-start justify-between gap-2">
          <span className={`text-sm ${unread ? 'font-semibold text-slate-800' : 'font-medium text-slate-600'}`}>
            {v.title}
          </span>
          <time
            dateTime={n.created_at}
            title={formatDateTime(n.created_at, tz)}
            className="shrink-0 pt-0.5 text-[11px] text-slate-400"
          >
            {formatRelative(n.created_at, tz)}
          </time>
        </span>
        <span className={`mt-0.5 block text-xs ${compact ? 'line-clamp-2' : ''} text-slate-500`}>{v.body}</span>
      </button>
      {unread && (
        <span className="absolute right-2 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-brand-500" aria-label="Unread" />
      )}
      {actions && <div className="relative z-10 flex shrink-0 items-center gap-1 self-center">{actions}</div>}
    </div>
  );
}
