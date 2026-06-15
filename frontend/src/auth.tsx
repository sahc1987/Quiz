import { useAppDispatch, useAppSelector } from './hooks';
import { login, logout, register } from './features/auth/authSlice';

/**
 * Ergonomic wrapper around the Redux auth slice. Components keep using
 * `useAuth()` while the actual state lives in the Redux store.
 *
 * `login`/`register` return the thunk promise via `.unwrap()`, so callers can
 * `await` them and catch the rejection value (an error message string).
 */
export function useAuth() {
  const dispatch = useAppDispatch();
  const { user, status, error } = useAppSelector((s) => s.auth);

  return {
    user,
    status,
    error,
    // `idle` = bootstrap hasn't resolved yet; treat as loading so guards wait.
    loading: status === 'idle' || status === 'loading',
    login: (username: string, password: string) =>
      dispatch(login({ username, password })).unwrap(),
    register: (username: string, email: string, password: string) =>
      dispatch(register({ username, email, password })).unwrap(),
    logout: () => dispatch(logout()),
  };
}
