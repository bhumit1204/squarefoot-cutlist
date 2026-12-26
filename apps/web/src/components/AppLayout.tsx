import { useEffect, useRef, type ReactNode } from 'react';
import { STEPS, usePagePart, type PageId } from '../routes';
import './AppLayout.css';
import { enterMovesOn } from './enterMovesOn';
import { PrintHeader } from './PrintHeader';
import { SaveNotice } from './SaveNotice';
import { Sidebar } from './Sidebar';
import { StepBar } from './StepBar';
import { SummaryBar } from './SummaryBar';

export function AppLayout({ page, children }: { page: PageId; children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const part = usePagePart();
  // Going from a list to one of its bills or customers, or to the next step, is a new page as well.
  const address = ['billing', 'customers', 'guide'].includes(page) ? `${page}/${part}` : page;
  const shownPage = useRef(address);

  const isStep = STEPS.some((step) => step.id === page);

  // After a page change, start at the top and tell screen readers about the new content.
  useEffect(() => {
    if (shownPage.current === address) return;
    shownPage.current = address;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [address]);

  return (
    <div className="app-layout">
      <Sidebar current={page} />
      <main className="app-layout__main" ref={main} tabIndex={-1} onKeyDown={enterMovesOn}>
        {/* Documents have their own header, and stickers have none */}
        {!['quotation', 'billing', 'stickers'].includes(page) && <PrintHeader />}
        <div className="app-layout__content stack">
          {isStep && <StepBar current={page} />}
          <SaveNotice />
          {children}
        </div>
        {isStep && <SummaryBar current={page} />}
      </main>
    </div>
  );
}
