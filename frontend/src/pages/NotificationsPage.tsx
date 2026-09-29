import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAppDispatch, useAppSelector } from '../hooks';
import {
  dismissNotification,
  fetchLatestNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../features/notifications/notificationsSlice';
import NotificationItem from '../components/NotificationItem';
import { BellIcon, CheckCircleIcon, XIcon } from '../components/icons';
import type { AppNotification } from '../types';

const PAGE = 20;
type Filter = 'all' | 'unread';

export default function NotificationsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const unreadCount = useAppSelector((s) => s.notifications.unreadCount);
  // Refetch the page whenever the bell's data changes (poll, read, dismiss).
  const bellVersion = useAppSelector((s) => s.notifications.latest);

  const [filter, setFilter] = useState<Filter>('all');
  const [items, setItems] = useState<AppNotification[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (before?: number) => {
      const qs = new URLSearchParams({ limit: String(PAGE) });
      if (before) qs.set('before', String(before));
      if (filter === 'unread') qs.set('unread', '1');
      return api<{ notifications: AppNotification[]; hasMore: boolean }>(`/api/notifications?${qs}`);
    },
    [filter],
  );

  // Keep the unread count fresh even if the bell hasn't loaded yet.
  useEffect(() => {
    dispatch(fetchLatestNotifications());
  }, [dispatch]);

  // Older pages the user has already loaded, so a refresh doesn't drop them.
  const olderRef = useRef<{ items: AppNotification[]; hasMore: boolean } | null>(null);

  // Refresh the first page on filter change and whenever the bell refreshes.
  useEffect(() => {
    let cancelled = false;
    load()
      .then((res) => {
        if (cancelled) return;
        const oldestFresh = res.notifications[res.notifications.length - 1]?.id ?? Infinity;
        const older = (olderRef.current?.items ?? []).filter(
          (n) => n.id < oldestFresh && (filter === 'all' || !n.read_at),
        );
        setItems([...res.notifications, ...older]);
        setHasMore(older.length ? (olderRef.current?.hasMore ?? false) : res.hasMore);
        setError('');
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, filter, bellVersion]);

  async function loadMore() {
    const last = items[items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const res = await load(last.id);
      const extra = res.notifications.filter((n) => !items.some((p) => p.id === n.id));
      olderRef.current = { items: [...(olderRef.current?.items ?? []), ...extra], hasMore: res.hasMore };
      setItems((prev) => [...prev, ...extra]);
      setHasMore(res.hasMore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more');
    } finally {
      setLoadingMore(false);
    }
  }

  function changeFilter(f: Filter) {
    if (f === filter) return;
    olderRef.current = null;
    setFilter(f);
    setItems([]);
    setLoading(true);
  }

  function open(n: AppNotification, link: string | null) {
    if (!n.read_at) dispatch(markNotificationRead(n.id));
    if (link) navigate(link);
  }

  function dismiss(id: number) {
    setItems((prev) => prev.filter((n) => n.id !== id));
    dispatch(dismissNotification(id));
  }

  const tab = (f: Filter, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={filter === f}
      onClick={() => changeFilter(f)}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
        filter === f ? 'bg-brand-500 text-white' : 'bg-white text-slate-500 hover:text-slate-800'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="text-sm text-slate-500">
            {unreadCount ? `${unreadCount} unread` : 'You’re all caught up.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div role="tablist" className="flex gap-1 rounded-full bg-slate-100 p-1">
            {tab('all', 'All')}
            {tab('unread', `Unread${unreadCount ? ` (${unreadCount})` : ''}`)}
          </div>
          <button
            type="button"
            className="btn-secondary !px-3 !py-1.5 !text-xs"
            disabled={!unreadCount}
            onClick={() => dispatch(markAllNotificationsRead())}
          >
            <CheckCircleIcon className="h-3.5 w-3.5" /> Mark all read
          </button>
        </div>
      </div>

      {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      <div className="overflow-hidden rounded-lg border border-slate-100 bg-white shadow-card">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton h-14" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <BellIcon className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-medium text-slate-600">
              {filter === 'unread' ? 'No unread notifications.' : 'No notifications yet.'}
            </p>
            <p className="text-xs text-slate-400">
              New assignments, deadlines and results will show up here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((n) => (
              <li key={n.id}>
                <NotificationItem
                  n={n}
                  onOpen={open}
                  actions={
                    <>
                      {!n.read_at && (
                        <button
                          type="button"
                          title="Mark as read"
                          aria-label="Mark as read"
                          onClick={() => dispatch(markNotificationRead(n.id))}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-brand-600"
                        >
                          <CheckCircleIcon className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        title="Dismiss"
                        aria-label="Dismiss"
                        onClick={() => dismiss(n.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-white hover:text-rose-600"
                      >
                        <XIcon className="h-4 w-4" />
                      </button>
                    </>
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {hasMore && !loading && (
        <div className="mt-4 text-center">
          <button type="button" className="btn-secondary" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? 'Loading…' : 'Load older'}
          </button>
        </div>
      )}
    </div>
  );
}
