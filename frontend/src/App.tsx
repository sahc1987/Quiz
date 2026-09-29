import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./components/Layout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import TakeQuizPage from "./pages/TakeQuizPage";
import HistoryPage from "./pages/HistoryPage";
import AdminQuizzesPage from "./pages/AdminQuizzesPage";
import AdminUsersPage from "./pages/AdminUsersPage";
import QuizEditorPage from "./pages/QuizEditorPage";
import AssignQuizPage from "./pages/AssignQuizPage";
import SettingsPage from "./pages/SettingsPage";
import NotificationsPage from "./pages/NotificationsPage";
import { useAppSelector } from "./hooks";
import { useEffect, type ReactNode } from "react";

function Protected({
  children,
  adminOnly,
}: {
  children: ReactNode;
  adminOnly?: boolean;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="p-10 text-center text-slate-500">Loading…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== "admin") return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const appName = useAppSelector((s) => s.settings.appName);
  useEffect(() => {
    document.title = appName;
  }, [appName]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        element={
          <Protected>
            <Layout />
          </Protected>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/quizzes/:id" element={<TakeQuizPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route
          path="/admin"
          element={
            <Protected adminOnly>
              <AdminQuizzesPage />
            </Protected>
          }
        />
        <Route
          path="/admin/quizzes"
          element={
            <Protected adminOnly>
              <AdminQuizzesPage />
            </Protected>
          }
        />
        <Route
          path="/admin/users"
          element={
            <Protected adminOnly>
              <AdminUsersPage />
            </Protected>
          }
        />
        <Route
          path="/admin/settings"
          element={
            <Protected adminOnly>
              <SettingsPage />
            </Protected>
          }
        />
        <Route
          path="/admin/quizzes/new"
          element={
            <Protected adminOnly>
              <QuizEditorPage />
            </Protected>
          }
        />
        <Route
          path="/admin/quizzes/:id/edit"
          element={
            <Protected adminOnly>
              <QuizEditorPage />
            </Protected>
          }
        />
        <Route
          path="/admin/quizzes/:id/assign"
          element={
            <Protected adminOnly>
              <AssignQuizPage />
            </Protected>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
