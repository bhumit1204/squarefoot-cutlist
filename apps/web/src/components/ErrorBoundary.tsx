import { Component, type ReactNode } from 'react';
import { WelcomeFrame } from '../pages/login/WelcomeFrame';
import { saveQueue } from '../state/saveQueue';
import { reportError } from '../state/reportErrors';
import { Button } from './Button';

/** Shown in place of an empty page when something in the app breaks. React needs a class for this. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override componentDidCatch(error: unknown) {
    reportError(error);
  }

  override render() {
    if (!this.state.hasFailed) return this.props.children;
    const open = async (address: string) => {
      // The last changes are sent first. The page asks if that doesn't work.
      await saveQueue.flush();
      window.location.hash = address;
      window.location.reload();
    };
    return (
      <WelcomeFrame title="Something went wrong">
        <p role="alert">This page can’t be shown. What you saved is safe. If it happens again, tell whoever looks after the app what you were doing.</p>
        <div className="row">
          <Button variant="primary" onClick={() => void open(window.location.hash)}>Open the page again</Button>
          <Button onClick={() => void open('#/billing')}>Go to Billing</Button>
        </div>
      </WelcomeFrame>
    );
  }
}
