import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { ApiError, api } from '../../api';

export interface AppSettings {
  appName: string;
  // IANA zone set by an admin; null means "use each viewer's local zone".
  timeZone: string | null;
}

interface SettingsState extends AppSettings {
  loaded: boolean;
}

const initialState: SettingsState = {
  appName: 'QuizApp',
  timeZone: null,
  loaded: false,
};

export const fetchSettings = createAsyncThunk('settings/fetch', async () => {
  const res = await api<{ settings: AppSettings }>('/api/settings');
  return res.settings;
});

export const saveSettings = createAsyncThunk<
  AppSettings,
  Partial<AppSettings>,
  { rejectValue: string }
>('settings/save', async (changes, { rejectWithValue }) => {
  try {
    const res = await api<{ settings: AppSettings }>('/api/settings', {
      method: 'PUT',
      body: changes,
    });
    return res.settings;
  } catch (err) {
    return rejectWithValue(err instanceof ApiError ? err.message : 'Could not save settings');
  }
});

const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchSettings.fulfilled, (_state, action) => ({ ...action.payload, loaded: true }))
      // Keep the defaults if the API is unreachable; the app still works.
      .addCase(fetchSettings.rejected, (state) => {
        state.loaded = true;
      })
      .addCase(saveSettings.fulfilled, (_state, action) => ({ ...action.payload, loaded: true }));
  },
});

export default settingsSlice.reducer;
