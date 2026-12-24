import type { ReactNode } from 'react';
import { Logo } from '../../components/Logo';
import './WelcomeFrame.css';

/** One card in the middle, for the screens before the app itself. */
export function WelcomeFrame({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="welcome">
      <Logo kind="full" />
      <div className="welcome__card stack">
        <h1 className="welcome__title">{title}</h1>
        {children}
      </div>
    </main>
  );
}
