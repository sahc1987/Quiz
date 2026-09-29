import { useEffect, useState, type FormEvent } from 'react';
import { useAppDispatch, useAppSelector } from '../hooks';
import { saveSettings } from '../features/settings/settingsSlice';
import { browserTimeZone, formatDateTime, zoneOffsetLabel } from '../time';
import TimeZonePicker from '../components/TimeZonePicker';

const MAX_NAME = 40;

export default function SettingsPage() {
  const dispatch = useAppDispatch();
  const saved = useAppSelector((s) => s.settings);

  const [appName, setAppName] = useState(saved.appName);
  const [timeZone, setTimeZone] = useState(saved.timeZone ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(() => new Date());

  // Pick up the stored values once they arrive from the API.
  useEffect(() => {
    setAppName(saved.appName);
    setTimeZone(saved.timeZone ?? '');
  }, [saved.appName, saved.timeZone]);

  // Tick the preview clock.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const local = browserTimeZone();
  const previewZone = timeZone || local;
  const trimmed = appName.trim();
  const dirty = trimmed !== saved.appName || (timeZone || null) !== saved.timeZone;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!trimmed) {
      setMessage({ ok: false, text: 'App name is required.' });
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await dispatch(saveSettings({ appName: trimmed, timeZone: timeZone || null }));
    setBusy(false);
    if (saveSettings.fulfilled.match(result)) {
      setMessage({ ok: true, text: 'Settings saved.' });
    } else {
      setMessage({ ok: false, text: result.payload ?? 'Could not save settings.' });
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="page-title">Settings</h1>
      <p className="mb-6 text-sm text-slate-500">These apply to everyone who uses the app.</p>

      <form onSubmit={onSubmit} className="space-y-5">
        <section className="card">
          <h2 className="panel-title">App name</h2>
          <p className="mb-4 text-xs text-slate-500">
            Shown in the sidebar, the top bar, the login page and the browser tab.
          </p>
          <label htmlFor="app-name" className="label">
            Name
          </label>
          <input
            id="app-name"
            className="input"
            value={appName}
            maxLength={MAX_NAME}
            onChange={(e) => setAppName(e.target.value)}
            required
          />
          <p className="mt-1 text-right text-[11px] text-slate-400">
            {appName.length}/{MAX_NAME}
          </p>
        </section>

        <section className="card">
          <h2 className="panel-title">Time zone</h2>
          <p className="mb-4 text-xs text-slate-500">
            All dates and times — the calendar, activity, history and results — are shown in this zone.
          </p>
          <label htmlFor="time-zone" className="label">
            Zone
          </label>
          <TimeZonePicker id="time-zone" value={timeZone} onChange={setTimeZone} now={now} />
          <p className="mt-1 text-[11px] text-slate-400">
            Search by city, region or offset — e.g. “Mexico”, “Europe”, “Tokyo” or “+9”.
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs">
            <span className="text-slate-500">
              Current time{timeZone ? ' there' : ' for you'}:{' '}
              <span className="font-semibold text-slate-700">
                {formatDateTime(now, previewZone, {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>{' '}
              <span className="text-slate-400">({zoneOffsetLabel(previewZone, now)})</span>
            </span>
            {timeZone !== local && (
              <button
                type="button"
                className="font-medium text-brand-600 hover:underline"
                onClick={() => setTimeZone(local)}
              >
                Use my zone ({local.replace(/_/g, ' ')})
              </button>
            )}
          </div>
        </section>

        <div className="flex items-center justify-end gap-3">
          {message && (
            <p role="status" className={`text-sm ${message.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
              {message.text}
            </p>
          )}
          <button type="submit" className="btn-primary" disabled={busy || !dirty}>
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
