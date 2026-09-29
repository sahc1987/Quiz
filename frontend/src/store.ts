import { combineReducers, configureStore } from '@reduxjs/toolkit';
import authReducer from './features/auth/authSlice';
import settingsReducer from './features/settings/settingsSlice';
import notificationsReducer from './features/notifications/notificationsSlice';

const rootReducer = combineReducers({
  auth: authReducer,
  settings: settingsReducer,
  notifications: notificationsReducer,
});

export type RootState = ReturnType<typeof rootReducer>;

/** Builds a store; tests call this to get a fresh one with preset state. */
export function setupStore(preloadedState?: Partial<RootState>) {
  return configureStore({ reducer: rootReducer, preloadedState });
}

export const store = setupStore();

export type AppStore = ReturnType<typeof setupStore>;
export type AppDispatch = AppStore['dispatch'];
