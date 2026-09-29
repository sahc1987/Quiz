import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import App from './App';
import { store } from './store';
import { bootstrapAuth } from './features/auth/authSlice';
import { fetchSettings } from './features/settings/settingsSlice';
import './index.css';

// Restore the session (if a token exists) before/while the app renders.
store.dispatch(bootstrapAuth());
store.dispatch(fetchSettings());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>
);
