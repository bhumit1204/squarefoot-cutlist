import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Tokens and base first, so component styles can build on them. Print last, so it wins.
import '@fontsource-variable/geist';
import './styles/tokens.css';
import './styles/base.css';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { JobProvider } from './state/JobContext';
import { watchErrors } from './state/reportErrors';
import { SessionGate } from './state/SessionContext';
import { SheetLayoutProvider } from './state/SheetLayoutContext';
import { SettingsProvider } from './state/SettingsContext';
import './styles/print.css';

watchErrors();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <SessionGate>
        {(start) => (
          <SettingsProvider start={start}>
            <JobProvider start={start}>
              <SheetLayoutProvider>
                <App />
              </SheetLayoutProvider>
            </JobProvider>
          </SettingsProvider>
        )}
      </SessionGate>
    </ErrorBoundary>
  </StrictMode>,
);
