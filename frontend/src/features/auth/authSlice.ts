import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { ApiError, api, getToken, setToken } from '../../api';
import type { User } from '../../types';

type Status = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  user: User | null;
  status: Status;
  error: string | null;
}

const initialState: AuthState = {
  user: null,
  status: 'idle',
  error: null,
};

function messageOf(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong';
}

// Restore the session on app start from a stored token.
export const bootstrapAuth = createAsyncThunk('auth/bootstrap', async () => {
  if (!getToken()) return null;
  try {
    const res = await api<{ user: User }>('/api/auth/me');
    return res.user;
  } catch {
    setToken(null);
    return null;
  }
});

export const login = createAsyncThunk<
  User,
  { username: string; password: string },
  { rejectValue: string }
>('auth/login', async (creds, { rejectWithValue }) => {
  try {
    const res = await api<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: creds,
    });
    setToken(res.token);
    return res.user;
  } catch (err) {
    return rejectWithValue(messageOf(err));
  }
});

export const register = createAsyncThunk<
  User,
  { username: string; email: string; password: string },
  { rejectValue: string }
>('auth/register', async (data, { rejectWithValue }) => {
  try {
    const res = await api<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: data,
    });
    setToken(res.token);
    return res.user;
  } catch (err) {
    return rejectWithValue(messageOf(err));
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    logout(state) {
      setToken(null);
      state.user = null;
      state.status = 'unauthenticated';
      state.error = null;
    },
    clearAuthError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // bootstrap
      .addCase(bootstrapAuth.pending, (state) => {
        state.status = 'loading';
      })
      .addCase(bootstrapAuth.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = action.payload ? 'authenticated' : 'unauthenticated';
      })
      .addCase(bootstrapAuth.rejected, (state) => {
        state.user = null;
        state.status = 'unauthenticated';
      })
      // login + register share the same outcome shape
      .addCase(login.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(login.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'authenticated';
      })
      .addCase(login.rejected, (state, action) => {
        state.status = 'unauthenticated';
        state.error = action.payload ?? 'Login failed';
      })
      .addCase(register.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(register.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'authenticated';
      })
      .addCase(register.rejected, (state, action) => {
        state.status = 'unauthenticated';
        state.error = action.payload ?? 'Registration failed';
      });
  },
});

export const { logout, clearAuthError } = authSlice.actions;
export default authSlice.reducer;
