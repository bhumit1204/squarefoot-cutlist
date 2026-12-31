import type { ReactNode } from 'react';
import { Logo } from '../../components/Logo';
import './WelcomeFrame.css';
import { WelcomeDrawing } from './WelcomeDrawing';

/** For the screens before the app itself. @param plain without the drawing, for what is only there for a moment */
export function WelcomeFrame({ title, plain, children }: { title: string; plain?: boolean; children: ReactNode }) {
  return (
    <main className={`welcome${plain ? ' welcome--plain' : ''}`}>
      {!plain && <WelcomeDrawing />}
      <div className="welcome__side">
        <div className="welcome__form stack">
          <Logo kind="full" />
          <h1 className="welcome__title">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}
