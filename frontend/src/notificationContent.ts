// Turns a notification's type + data into what the UI shows. Dates are
// formatted here (not on the server) so they follow the app's time zone.
import type { ComponentType, SVGProps } from 'react';
import type { AppNotification } from './types';
import { formatDateTime } from './time';
import {
  AlertIcon,
  BookIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  RefreshIcon,
  UsersIcon,
  XCircleIcon,
} from './components/icons';

export interface NotificationView {
  title: string;
  body: string;
  link: string | null;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  // Tailwind classes for the icon chip.
  tone: string;
}

const due = (iso: string | null | undefined, tz: string) =>
  iso
    ? formatDateTime(iso, tz, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : null;

export function describeNotification(n: AppNotification, tz: string): NotificationView {
  const quiz = n.data.quizTitle ?? 'A quiz';
  const take = n.quiz_id ? `/quizzes/${n.quiz_id}` : null;
  const pct = n.data.total ? Math.round(((n.data.score ?? 0) / n.data.total) * 100) : 0;

  switch (n.type) {
    case 'assigned': {
      const d = due(n.data.dueAt, tz);
      return {
        title: 'New quiz assigned',
        body: d ? `${quiz} — due ${d}.` : `${quiz} is ready for you. No deadline.`,
        link: take,
        icon: BookIcon,
        tone: 'bg-brand-100 text-brand-600',
      };
    }
    case 'due_soon':
      return {
        title: 'Due soon',
        body: `${quiz} is due ${due(n.data.dueAt, tz)} and you haven't taken it yet.`,
        link: take,
        icon: ClockIcon,
        tone: 'bg-amber-100 text-amber-700',
      };
    case 'overdue':
      return {
        title: 'Overdue',
        body: `${quiz} was due ${due(n.data.dueAt, tz)}. You can still take it.`,
        link: take,
        icon: AlertIcon,
        tone: 'bg-rose-100 text-rose-600',
      };
    case 'due_changed': {
      const d = due(n.data.dueAt, tz);
      return {
        title: 'Due date changed',
        body: d ? `${quiz} is now due ${d}.` : `${quiz} no longer has a due date.`,
        link: take,
        icon: CalendarIcon,
        tone: 'bg-sky-100 text-sky-700',
      };
    }
    case 'unassigned':
      return {
        title: 'Quiz removed',
        body: `${quiz} is no longer assigned to you.`,
        link: null,
        icon: XCircleIcon,
        tone: 'bg-slate-100 text-slate-500',
      };
    case 'quiz_deleted':
      return {
        title: 'Quiz deleted',
        body: `${quiz} was deleted by an admin.`,
        link: null,
        icon: XCircleIcon,
        tone: 'bg-slate-100 text-slate-500',
      };
    case 'low_score':
      return {
        title: 'Want another try?',
        body: `You scored ${pct}% on ${quiz}. A retake could lift your score.`,
        link: take,
        icon: RefreshIcon,
        tone: 'bg-orange-100 text-orange-700',
      };
    case 'admin_completed':
      return {
        title: `${n.data.username} completed a quiz`,
        body: `${quiz}: ${n.data.score}/${n.data.total} (${pct}%)${n.data.late ? ' — submitted after the due date' : ''}.`,
        link: '/history',
        icon: CheckCircleIcon,
        tone: 'bg-emerald-100 text-emerald-700',
      };
    case 'admin_overdue':
      return {
        title: `${n.data.username} missed a deadline`,
        body: `${quiz} was due ${due(n.data.dueAt, tz)} and hasn't been taken.`,
        link: n.quiz_id ? `/admin/quizzes/${n.quiz_id}/assign` : null,
        icon: UsersIcon,
        tone: 'bg-rose-100 text-rose-600',
      };
    default:
      return { title: 'Notification', body: quiz, link: null, icon: AlertIcon, tone: 'bg-slate-100 text-slate-500' };
  }
}
