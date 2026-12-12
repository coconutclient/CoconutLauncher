import * as Sentry from '@sentry/electron/main';
import { app } from 'electron';

const DEFAULT_SENTRY_DSN =
  'https://7a46e806df4d77979aad636747c4caec@o4512587025285120.ingest.de.sentry.io/4512587031052368';

let diagnosticsEnabled = true;

export function setDiagnosticsEnabled(enabled: boolean): void {
  diagnosticsEnabled = enabled;
}

export function scrubPii(input: string): string {
  return input
    .replace(/([A-Za-z]:\\Users\\)([^\\/:*?"<>|\r\n]+)/gi, '$1<user>')
    .replace(/(\/Users\/)([^/\r\n]+)/g, '$1<user>')
    .replace(/(\/home\/)([^/\r\n]+)/g, '$1<user>')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer <redacted>');
}

export function initMainSentry(): void {
  const dsn = process.env.SENTRY_DSN || DEFAULT_SENTRY_DSN;

  Sentry.init({
    dsn,
    release: `coconut-launcher@${app.getVersion()}`,
    environment: app.isPackaged ? 'production' : 'development',
    tracesSampleRate: app.isPackaged ? 0.1 : 1.0,
    beforeSend(event) {
      if (!diagnosticsEnabled) return null;

      delete event.user;
      delete event.server_name;

      if (event.message) {
        event.message = scrubPii(event.message);
      }

      if (event.exception?.values) {
        for (const ex of event.exception.values) {
          if (ex.value) ex.value = scrubPii(ex.value);
          if (ex.stacktrace?.frames) {
            for (const frame of ex.stacktrace.frames) {
              if (frame.filename) frame.filename = scrubPii(frame.filename);
              if (frame.abs_path) frame.abs_path = scrubPii(frame.abs_path);
            }
          }
        }
      }

      return event;
    }
  });
}
