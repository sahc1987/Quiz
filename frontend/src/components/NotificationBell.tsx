import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../hooks';
import {
  fetchLatestNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../features/notifications/notificationsSlice';
import type { AppNotification } from '../types';
import { BellIcon } from './icons';
import NotificationItem from './NotificationItem';

const POLL_MS = 30_000;

/** Top-bar bell: unread badge, dropdown of the latest items, and polling. */
export default function NotificationBell() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { latest, unreadCount, loaded } = useAppSelector((s) => s.notifications);
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  // Poll, and refresh right away when the tab regains focus.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') dispatch(fetchLatestNotifications());
    };
    refresh();
    const id = setInterval(refresh, POLL_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [dispatch]);

  // Close on outside click or Escape.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function openItem(n: AppNotification, link: string | null) {
    if (!n.read_at) dispatch(markNotificationRead(n.id));
    setOpen(false);
    if (link) navigate(link);
  }

  const badge = unreadCount > 99 ? '99+' : String(unreadCount);

  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          if (!open) dispatch(fetchLatestNotifications());
        }}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
        className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
          open ? 'border-brand-300 text-brand-600' : 'border-slate-200 text-slate-500 hover:border-brand-300 hover:text-brand-600'
        }`}
      >
        <BellIcon className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {badge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed inset-x-3 top-16 z-40 overflow-hidden rounded-xl border border-slate-100 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm font-semibold text-slate-800">
              Notifications
              {unreadCount > 0 && (
                <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                  {unreadCount} new
                </span>
              )}
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                className="text-xs font-medium text-brand-600 hover:underline"
                onClick={() => dispatch(markAllNotificationsRead())}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[26rem] divide-y divide-slate-100 overflow-y-auto">
            {!loaded ? (
              <p className="px-4 py-8 text-center text-sm text-slate-400">Loading…</p>
            ) : latest.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <BellIcon className="mx-auto h-8 w-8 text-slate-300" />
                <p className="mt-2 text-sm text-slate-500">You're all caught up.</p>
              </div>
            ) : (
              latest.map((n) => <NotificationItem key={n.id} n={n} onOpen={openItem} compact />)
            )}
          </div>

          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="block border-t border-slate-100 py-2.5 text-center text-xs font-semibold text-brand-600 hover:bg-slate-50"
          >
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
