import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Tokens and base first, so component styles can build on them. Print last, so it wins.
import './styles/tokens.css';
import './styles/base.css';
import { App } from './App';
import { SettingsProvider } from './state/SettingsContext';
import './styles/print.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <App />
    </SettingsProvider>
  </StrictMode>,
);
