import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useAppSelector } from '../hooks';

export default function LoginPage() {
  const { user, login, register } = useAuth();
  const appName = useAppSelector((s) => s.settings.appName);
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      setError(
        typeof err === 'string'
          ? err
          : err instanceof Error
            ? err.message
            : 'Something went wrong'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="animate-floaty mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-500 to-accent-500 text-3xl shadow-pop">
            🧠
          </div>
          <h1 className="mt-4 bg-gradient-to-r from-brand-600 to-accent-500 bg-clip-text text-3xl font-extrabold text-transparent">
            {appName}
          </h1>
          <p className="text-sm font-semibold text-slate-500">
            {mode === 'login' ? 'Sign in to take quizzes 🎯' : 'Create an account ✨'}
          </p>
        </div>

        <form onSubmit={onSubmit} className="card animate-pop space-y-4">
          <div>
            <label htmlFor="login-username" className="label">Username</label>
            <input
              id="login-username"
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              required
            />
          </div>

          {mode === 'register' && (
            <div>
              <label htmlFor="login-email" className="label">Email (optional)</label>
              <input
                id="login-email"
                className="input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          )}

          <div>
            <label htmlFor="login-password" className="label">Password</label>
            <input
              id="login-password"
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}

          <button className="btn-primary w-full" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Register'}
          </button>

          <p className="text-center text-sm text-slate-500">
            {mode === 'login' ? "Don't have an account? " : 'Already have one? '}
            <button
              type="button"
              className="font-medium text-brand-600 hover:underline"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
              }}
            >
              {mode === 'login' ? 'Register' : 'Sign in'}
            </button>
          </p>
        </form>

        <div className="mt-4 rounded-lg bg-slate-100 p-3 text-center text-xs text-slate-500">
          Demo accounts — admin: <b>admin / admin123</b> · user: <b>user / user123</b>
        </div>
      </div>
    </div>
  );
}
