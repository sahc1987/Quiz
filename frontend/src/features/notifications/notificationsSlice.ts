import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api } from '../../api';
import type { AppNotification } from '../../types';

// Holds the latest few notifications for the bell; the Notifications page
// pages through the full list itself and keeps this in sync via these thunks.
const BELL_LIMIT = 8;

interface NotificationsState {
  latest: AppNotification[];
  unreadCount: number;
  loaded: boolean;
}

const initialState: NotificationsState = { latest: [], unreadCount: 0, loaded: false };

interface ListResponse {
  notifications: AppNotification[];
  hasMore: boolean;
  unreadCount: number;
}

export const fetchLatestNotifications = createAsyncThunk('notifications/fetchLatest', () =>
  api<ListResponse>(`/api/notifications?limit=${BELL_LIMIT}`),
);

// Each change re-fetches the bell so the unread count comes from the server.
export const markNotificationRead = createAsyncThunk(
  'notifications/markRead',
  async (id: number, { dispatch }) => {
    await api(`/api/notifications/${id}/read`, { method: 'POST' });
    await dispatch(fetchLatestNotifications());
    return id;
  },
);

export const markAllNotificationsRead = createAsyncThunk(
  'notifications/markAllRead',
  async (_: void, { dispatch }) => {
    await api('/api/notifications/read-all', { method: 'POST' });
    await dispatch(fetchLatestNotifications());
  },
);

export const dismissNotification = createAsyncThunk(
  'notifications/dismiss',
  async (id: number, { dispatch }) => {
    await api(`/api/notifications/${id}`, { method: 'DELETE' });
    await dispatch(fetchLatestNotifications());
    return id;
  },
);

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    resetNotifications: () => initialState,
  },
  extraReducers: (builder) => {
    builder.addCase(fetchLatestNotifications.fulfilled, (state, action) => {
      state.latest = action.payload.notifications;
      state.unreadCount = action.payload.unreadCount;
      state.loaded = true;
    });
  },
});

export const { resetNotifications } = notificationsSlice.actions;
export default notificationsSlice.reducer;
