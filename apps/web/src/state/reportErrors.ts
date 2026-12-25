import { api, ApiError } from './api';

/** A page that keeps failing shouldn't keep sending. */
const MOST = 5;
let sent = 0;

/** Tells the server about an error in the code. It keeps only the kind of error and the lines of code. */
export function reportError(error: unknown): void {
  // The server answered with these itself, or can't be reached.
  if (!(error instanceof Error) || error instanceof ApiError || sent >= MOST) return;
  sent++;
  const { name, message, stack } = error;
  const page = window.location.hash.split('/')[1] || 'job';
  api('POST', '/errors', { error: { name, message, stack }, page }).catch(() => {});
}

/** Errors that nothing else catches. Those while drawing a page go through ErrorBoundary. */
export function watchErrors(): void {
  window.addEventListener('error', (event) => reportError(event.error));
  window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
}
