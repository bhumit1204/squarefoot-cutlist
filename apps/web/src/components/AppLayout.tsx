import { useEffect, useRef, type ReactNode } from 'react';
import { STEPS, type PageId } from '../routes';
import './AppLayout.css';
import { enterMovesOn } from './enterMovesOn';
import { PrintHeader } from './PrintHeader';
import { Sidebar } from './Sidebar';
import { StepBar } from './StepBar';
import { SummaryBar } from './SummaryBar';

export function AppLayout({ page, children }: { page: PageId; children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const shownPage = useRef(page);

  const isStep = STEPS.some((step) => step.id === page);

  // After a page change, start at the top and tell screen readers about the new content.
  useEffect(() => {
    if (shownPage.current === page) return;
    shownPage.current = page;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [page]);

  return (
    <div className="app-layout">
      <Sidebar current={page} />
      <main className="app-layout__main" ref={main} tabIndex={-1} onKeyDown={enterMovesOn}>
        {/* The quotation and bill have their own header */}
        {page !== 'quotation' && <PrintHeader />}
        <div className="app-layout__content stack">
          {isStep && <StepBar current={page} />}
          {children}
        </div>
        {isStep && <SummaryBar current={page} />}
      </main>
    </div>
  );
}
