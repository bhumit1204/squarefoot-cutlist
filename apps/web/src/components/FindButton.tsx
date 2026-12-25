import { useEffect, useState } from 'react';
import { FindDialog } from './FindDialog';
import { LineIcon } from './LineIcon';

/** Finds anything in the app. Also opens with Ctrl K. */
export function FindButton() {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => {
    const open = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      // Not over another window, which may have something typed in it.
      if (!document.querySelector('dialog[open]')) setIsOpen(true);
    };
    window.addEventListener('keydown', open);
    return () => window.removeEventListener('keydown', open);
  }, []);
  return (
    <>
      <button type="button" className="sidebar__link sidebar__find" aria-keyshortcuts="Control+K" onClick={() => setIsOpen(true)}>
        <LineIcon name="search" />
        Find
        <span className="sidebar__key" aria-hidden="true">Ctrl K</span>
      </button>
      {isOpen && <FindDialog onClose={() => setIsOpen(false)} />}
    </>
  );
}
