import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Tokens and base first, so component styles can build on them. Print last, so it wins.
import './styles/tokens.css';
import './styles/base.css';
import { App } from './App';
import { JobProvider } from './state/JobContext';
import { SessionGate } from './state/SessionContext';
import { SheetLayoutProvider } from './state/SheetLayoutContext';
import { SettingsProvider } from './state/SettingsContext';
import './styles/print.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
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
  </StrictMode>,
);
