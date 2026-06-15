import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-1.5 text-sm font-bold transition-all ${
      isActive
        ? 'bg-gradient-to-r from-brand-600 to-accent-500 text-white shadow-pop'
        : 'text-slate-500 hover:bg-white hover:text-brand-700'
    }`;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-white/60 bg-white/70 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-xl shadow-pop">
              🧠
            </span>
            <span className="bg-gradient-to-r from-brand-600 to-accent-500 bg-clip-text font-display text-xl font-extrabold text-transparent">
              QuizApp
            </span>
          </Link>
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={navClass}>
              Dashboard
            </NavLink>
            <NavLink to="/history" className={navClass}>
              History
            </NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navClass}>
                Admin
              </NavLink>
            )}
            <div className="ml-2 flex items-center gap-3 border-l border-slate-200 pl-3">
              <span className="hidden items-center gap-1.5 text-sm font-semibold text-slate-600 sm:flex">
                {user?.username}
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-700">
                  {user?.role}
                </span>
              </span>
              <button
                className="btn-secondary !px-4 !py-1.5"
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
              >
                Logout
              </button>
            </div>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
