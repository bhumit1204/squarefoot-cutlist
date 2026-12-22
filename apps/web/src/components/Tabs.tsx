import type { KeyboardEvent, ReactNode } from 'react';
import './Tabs.css';

interface Tab {
  id: string;
  label: string;
  /** Shown smaller, after the label. */
  note?: string;
}

interface Props {
  label: string;
  tabs: Tab[];
  selected: string;
  onSelect: (id: string) => void;
  /** The content of the selected tab. */
  children: ReactNode;
}

/** One part of a page at a time. The arrow, Home and End keys move between the tabs. */
export function Tabs({ label, tabs, selected, onSelect, children }: Props) {
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((t) => t.id === selected);
    const next = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onSelect(tabs[next]!.id);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')[next]!.focus();
  };

  return (
    <div className="tabs">
      <div className="tabs__list no-print" role="tablist" aria-label={label} onKeyDown={move}>
        {tabs.map((tab) => (
          <button
            key={tab.id} type="button" role="tab" className="tabs__tab" id={`tab-${tab.id}`}
            aria-selected={tab.id === selected} aria-controls="tabs-panel"
            tabIndex={tab.id === selected ? 0 : -1} onClick={() => onSelect(tab.id)}
          >
            {tab.label}
            {tab.note && <span className="tabs__note">{tab.note}</span>}
          </button>
        ))}
      </div>
      <div className="tabs__panel" role="tabpanel" id="tabs-panel" aria-labelledby={`tab-${selected}`}>
        {children}
      </div>
    </div>
  );
}
