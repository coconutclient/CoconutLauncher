import * as Sentry from '@sentry/electron/renderer';
import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/inter/800.css';
import { App } from './App';
import { loadConsent } from './components/ConsentModal';
import { LogsWindow } from './views/LogsWindow';
import './index.css';

Sentry.init({
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: import.meta.env.PROD ? 0.1 : 1.0
});

const initialConsent = loadConsent();
if (initialConsent) {
  void window.coconut?.privacy?.setDiagnostics(initialConsent.diagnostics);
}

const isLogsWindow = new URLSearchParams(window.location.search).get('window') === 'logs';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {isLogsWindow ? <LogsWindow /> : <App />}
  </React.StrictMode>
);
