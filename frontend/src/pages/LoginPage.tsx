import { useState, type ComponentType, type FormEvent, type SVGProps } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useAppSelector } from '../hooks';
import { BellIcon, BookIcon, CalendarIcon, ChartIcon } from '../components/icons';

type Mode = 'login' | 'register';

// The dashboard's four card colours, reused for the feature tiles.
const FEATURES: { icon: ComponentType<SVGProps<SVGSVGElement>>; color: string; title: string; text: string }[] = [
  { icon: BookIcon, color: '#f07470', title: 'Assigned quizzes', text: 'See exactly what’s yours to take.' },
  { icon: CalendarIcon, color: '#f5b90f', title: 'Due dates', text: 'Reminders before anything is late.' },
  { icon: ChartIcon, color: '#34b35a', title: 'Instant results', text: 'Scores and a full answer review.' },
  { icon: BellIcon, color: '#a99be0', title: 'Notifications', text: 'New work and results as they happen.' },
];

const DEMO = [
  { label: 'Admin', username: 'admin', password: 'admin123' },
  { label: 'Learner', username: 'user', password: 'user123' },
];

export default function LoginPage() {
  const { user, login, register } = useAuth();
  const appName = useAppSelector((s) => s.settings.appName);
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') await login(username, password);
      else await register(username, email, password);
      navigate('/');
    } catch (err) {
      // Thunks reject with a message string (rejectWithValue).
      let message = 'Something went wrong';
      if (typeof err === 'string') message = err;
      else if (err instanceof Error) message = err.message;
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError('');
  }

  function fillDemo(demo: (typeof DEMO)[number]) {
    switchMode('login');
    setUsername(demo.username);
    setPassword(demo.password);
  }

  const tab = (value: Mode, label: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={mode === value}
      onClick={() => switchMode(value)}
      className={`flex-1 rounded-md py-2 text-sm font-semibold transition-colors ${
        mode === value ? 'bg-white text-brand-600 shadow-card' : 'text-slate-500 hover:text-slate-800'
      }`}
    >
      {label}
    </button>
  );

  let submitLabel = mode === 'login' ? 'Sign in' : 'Create account';
  if (busy) submitLabel = 'Please wait…';

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-500 to-brand-700 p-12 text-white lg:flex lg:flex-col">
        <span aria-hidden="true" className="absolute -right-24 -top-24 h-80 w-80 rounded-full border-[40px] border-white/5" />
        <span aria-hidden="true" className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-white/5" />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-2xl">🧠</span>
          <span className="text-xl font-semibold">{appName}</span>
        </div>

        <div className="relative my-auto max-w-md py-12">
          <h2 className="text-4xl font-semibold leading-tight text-white">
            Quizzes, deadlines and results in one place.
          </h2>
          <p className="mt-4 text-white/75">
            Take the quizzes assigned to you, keep track of what’s due, and see how you’re doing by topic.
          </p>

          <ul className="mt-10 grid grid-cols-2 gap-4">
            {FEATURES.map(({ icon: Ico, color, title, text }) => (
              <li key={title} className="rounded-xl bg-white/10 p-4 backdrop-blur-sm">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-white"
                  style={{ backgroundColor: color }}
                >
                  <Ico className="h-4 w-4" />
                </span>
                <p className="mt-3 text-sm font-semibold">{title}</p>
                <p className="mt-0.5 text-xs text-white/70">{text}</p>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/50">© {new Date().getFullYear()} {appName}</p>
      </aside>

      {/* Sign-in card */}
      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500 text-2xl text-white">🧠</span>
            <span className="text-xl font-semibold text-slate-800">{appName}</span>
          </div>

          <div className="rounded-xl border border-slate-100 bg-white p-6 shadow-card sm:p-8">
            <h1 className="text-2xl font-semibold text-slate-800">
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {mode === 'login' ? `Sign in to ${appName} to continue.` : `Join ${appName} to start taking quizzes.`}
            </p>

            <div role="tablist" aria-label="Sign in or register" className="mt-6 flex gap-1 rounded-lg bg-slate-100 p-1">
              {tab('login', 'Sign in')}
              {tab('register', 'Register')}
            </div>

            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="login-username" className="label">
                  Username
                </label>
                <input
                  id="login-username"
                  className="input"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoComplete="username"
                  autoFocus
                  required
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="login-email" className="label">
                    Email (optional)
                  </label>
                  <input
                    id="login-email"
                    className="input"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                  />
                </div>
              )}

              <div>
                <label htmlFor="login-password" className="label">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    className="input !pr-16"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    minLength={mode === 'register' ? 6 : undefined}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-2 my-auto h-7 rounded-md px-2 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                {mode === 'register' && <p className="mt-1 text-[11px] text-slate-400">At least 6 characters.</p>}
              </div>

              {error && (
                <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error}
                </p>
              )}

              <button type="submit" className="btn-primary w-full !py-2.5" disabled={busy}>
                {submitLabel}
              </button>
            </form>
          </div>

          <div className="mt-4 rounded-xl border border-slate-100 bg-white p-4 shadow-card">
            <p className="text-xs font-medium text-slate-500">Try a demo account</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {DEMO.map((d) => (
                <button
                  key={d.username}
                  type="button"
                  onClick={() => fillDemo(d)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-left transition-colors hover:border-brand-300 hover:bg-brand-50"
                >
                  <span className="block text-xs font-semibold text-slate-700">{d.label}</span>
                  <span className="block text-[11px] text-slate-400">
                    {d.username} / {d.password}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
