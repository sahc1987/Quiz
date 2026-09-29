import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { setupStore, type RootState } from '../store';
import type { User } from '../types';

export const adminUser: User = { id: 1, username: 'admin', email: null, role: 'admin' };
export const learner: User = { id: 2, username: 'ana', email: 'ana@example.com', role: 'user' };

/** Store state for a signed-in user (settings loaded, zone fixed to UTC). */
export function signedIn(user: User | null, overrides: Partial<RootState> = {}): Partial<RootState> {
  return {
    auth: { user, status: user ? 'authenticated' : 'unauthenticated', error: null },
    settings: { appName: 'QuizApp', timeZone: 'UTC', loaded: true },
    ...overrides,
  };
}

/** Shows the current URL so tests can assert navigation. */
function LocationProbe() {
  const loc = useLocation();
  return <output data-testid="location">{loc.pathname + loc.search}</output>;
}

interface Options {
  route?: string;
  path?: string;
  state?: Partial<RootState>;
}

/**
 * Render inside Redux + a memory router. `path` is the route pattern the UI is
 * mounted on (so useParams works); every other URL renders nothing.
 */
export function renderWithProviders(ui: ReactElement, { route = '/', path = '*', state }: Options = {}) {
  const store = setupStore(state ?? signedIn(learner));
  const utils = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path={path} element={ui} />
          {path !== '*' && <Route path="*" element={null} />}
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </Provider>,
  );
  return { store, ...utils, location: () => utils.getByTestId('location').textContent };
}
