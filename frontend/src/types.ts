export type Role = 'admin' | 'user';

export interface User {
  id: number;
  username: string;
  email: string | null;
  role: Role;
}

export interface QuizSummary {
  id: number;
  title: string;
  description: string | null;
  topic: string;
  time_limit_seconds: number; // 0 = no limit
  is_published: boolean;
  created_at: string;
  question_count: number;
  assignee_count?: number; // present in the admin list only
  assigned_at?: string; // learner list only
  due_at?: string | null; // learner list only
}

export interface Option {
  id: number;
  text: string;
  position: number;
  is_correct?: boolean; // present only for admins
}

export interface Question {
  id: number;
  text: string;
  position: number;
  options: Option[];
}

export interface Quiz {
  id: number;
  title: string;
  description: string | null;
  topic: string;
  time_limit_seconds: number; // 0 = no limit
  is_published: boolean;
  created_by: number | null;
  created_at: string;
  questions: Question[];
}

export interface SubmitResult {
  score: number;
  total: number;
  results: {
    questionId: number;
    correct: boolean;
    correctOptionIds: number[];
    selectedOptionIds: number[];
  }[];
}

export interface Attempt {
  id: number;
  quiz_id: number;
  quiz_title: string;
  quiz_topic: string;
  score: number;
  total: number;
  time_taken_seconds: number | null;
  created_at: string;
  username?: string;
  user_id?: number;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string | null;
  role: Role;
}

// Shapes used by the admin quiz editor (before the quiz is saved).
export interface DraftOption {
  text: string;
  is_correct: boolean;
}

export interface DraftQuestion {
  text: string;
  options: DraftOption[];
}

export type NotificationType =
  | 'assigned'
  | 'due_soon'
  | 'overdue'
  | 'due_changed'
  | 'unassigned'
  | 'quiz_deleted'
  | 'low_score'
  | 'admin_completed'
  | 'admin_overdue';

export interface AppNotification {
  id: number;
  type: NotificationType;
  quiz_id: number | null;
  data: {
    quizTitle?: string;
    dueAt?: string | null;
    previousDueAt?: string | null;
    username?: string;
    userId?: number;
    score?: number;
    total?: number;
    late?: boolean;
  };
  read_at: string | null;
  created_at: string;
}
