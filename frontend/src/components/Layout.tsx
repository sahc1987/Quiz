import { useEffect, useState, type ComponentType, type FormEvent, type SVGProps } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { useAppDispatch, useAppSelector } from '../hooks';
import { resetNotifications } from '../features/notifications/notificationsSlice';
import NotificationBell from './NotificationBell';
import {
  BookIcon,
  HistoryIcon,
  HomeIcon,
  LogoutIcon,
  SearchIcon,
  SettingsIcon,
  UsersIcon,
} from './icons';

interface NavItem {
  to: string;
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  end?: boolean;
}

export default function Layout() {
  const { user, logout } = useAuth();
  const appName = useAppSelector((s) => s.settings.appName);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');

  // Keep the box in sync when the URL's ?q= changes (e.g. back button).
  useEffect(() => {
    if (location.pathname === '/') setSearch(params.get('q') ?? '');
  }, [location.pathname, params]);

  const nav: NavItem[] = [
    { to: '/', label: 'Dashboard', icon: HomeIcon, end: true },
    ...(user?.role === 'admin'
      ? [
          { to: '/admin/quizzes', label: 'Quizzes', icon: BookIcon },
          { to: '/admin/users', label: 'Users', icon: UsersIcon },
          { to: '/admin/settings', label: 'Settings', icon: SettingsIcon },
        ]
      : []),
    { to: '/history', label: 'History', icon: HistoryIcon },
  ];

  function onSearch(e: FormEvent) {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/?q=${encodeURIComponent(q)}` : '/');
  }

  const sideLink = ({ isActive }: { isActive: boolean }) =>
    `relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive
        ? 'bg-brand-50 text-brand-600 before:absolute before:-left-3 before:top-1.5 before:h-7 before:w-1 before:rounded-r before:bg-brand-500'
        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
    }`;

  const topLink = ({ isActive }: { isActive: boolean }) =>
    `flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${
      isActive ? 'bg-brand-500 text-white' : 'bg-white text-slate-500'
    }`;

  return (
    <div className="min-h-screen lg:pl-56">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-slate-100 bg-white px-3 py-5 lg:flex">
        <Link to="/" className="mb-8 flex items-center gap-2.5 px-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 text-lg text-white">
            🧠
          </span>
          <span className="truncate text-lg font-semibold text-slate-800">{appName}</span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Main">
          {nav.map(({ to, label, icon: Ico, end }) => (
            <NavLink key={to} to={to} end={end} className={sideLink}>
              <Ico className="h-[18px] w-[18px]" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Top bar */}
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-white">
        <div className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
          <p className="hidden shrink-0 text-sm font-semibold text-slate-700 sm:block">
            Welcome to {appName}
          </p>
          <Link to="/" className="shrink-0 text-lg sm:hidden" aria-label="Home">
            🧠
          </Link>

          <form
            onSubmit={onSearch}
            role="search"
            className="flex min-w-0 max-w-md flex-1 items-center rounded-full bg-slate-100 py-1 pl-4 pr-1 sm:ml-6 sm:mr-auto"
          >
            <label htmlFor="global-search" className="sr-only">
              Search quizzes
            </label>
            <input
              id="global-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quizzes"
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
            />
            <button
              type="submit"
              className="flex h-7 w-10 items-center justify-center rounded-full bg-brand-500 text-white transition-colors hover:bg-brand-600"
              aria-label="Search"
            >
              <SearchIcon className="h-4 w-4" />
            </button>
          </form>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden text-right leading-tight md:block">
              <p className="text-sm font-medium text-slate-700">{user?.username}</p>
              <p className="text-[11px] capitalize text-slate-400">{user?.role}</p>
            </div>
            <span
              className="hidden h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold uppercase text-brand-600 sm:flex"
              aria-hidden="true"
            >
              {user?.username?.[0] ?? '?'}
            </span>
            <NotificationBell />
            <button
              type="button"
              title="Log out"
              aria-label="Log out"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-brand-300 hover:text-brand-600"
              onClick={() => {
                logout();
                dispatch(resetNotifications());
                navigate('/login');
              }}
            >
              <LogoutIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Nav (mobile / tablet) */}
        <nav
          className="flex gap-2 overflow-x-auto border-t border-slate-100 bg-dash-page px-4 py-2 lg:hidden"
          aria-label="Main"
        >
          {nav.map(({ to, label, icon: Ico, end }) => (
            <NavLink key={to} to={to} end={end} className={topLink}>
              <Ico className="h-3.5 w-3.5" />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
