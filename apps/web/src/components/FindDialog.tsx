import { useState } from 'react';
import { documentNumber, longDate, wholeRupees } from '../format';
import { BUSINESS_PAGES, goTo, JOB_PAGES, useCanOpen, useTitleOf } from '../routes';
import { useJob } from '../state/JobContext';
import { useAction } from '../state/useAction';
import { latestOnly, useDocuments } from '../state/useDocuments';
import { Button } from './Button';
import { Dialog } from './Dialog';
import './FindDialog.css';
import { Notice } from './Notice';
import { TextField } from './TextField';

const SHOWN = 8;
interface Found {
  key: string;
  what: string;
  name: string;
  detail: string;
  open: () => unknown;
}

/** One box for jobs, customers, bills, quotations and screens. Shows only what this user may open. */
export function FindDialog({ onClose }: { onClose: () => void }) {
  const { jobs, customers, openJob } = useJob();
  const { documents } = useDocuments();
  const canOpen = useCanOpen();
  const titleOf = useTitleOf();
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState(0);
  const { busy, error, run } = useAction();

  const jobPage = JOB_PAGES.find((page) => canOpen(page.id));
  const phones = new Map(customers.map((c) => [c.id, c.phone]));
  const all: Found[] = [
    ...(jobPage ? jobs.map((j) => ({
      key: j.id, what: 'Job', name: [j.number, j.customerName].filter(Boolean).join(', '), detail: phones.get(j.customerId ?? '') ?? '',
      open: async () => { await openJob(j.id); goTo(jobPage.id); },
    })) : []),
    ...(canOpen('customers') ? customers.map((c) => ({
      key: c.id, what: 'Customer', name: c.name, detail: c.phone, open: () => goTo('customers', c.id),
    })) : []),
    ...(canOpen('billing') ? latestOnly(documents ?? []).filter((d) => !d.demo).map((d) => ({
      key: d.id, what: d.kind === 'bill' ? 'Bill' : 'Quotation', name: `${documentNumber(d)}, ${d.customerName}`,
      detail: `${wholeRupees(d.total)}, ${longDate(d.date, 'short')}${d.cancelled ? ', cancelled' : ''}. ${d.customerPhone}`,
      open: () => goTo('billing', d.id),
    })) : []),
    ...[...JOB_PAGES, ...BUSINESS_PAGES].filter((page) => canOpen(page.id)).map((page) => ({
      key: page.id, what: 'Screen', name: titleOf(page.id), detail: '', open: () => goTo(page.id),
    })),
  ];
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  // Phone numbers are found however they are spaced.
  const digits = search.replace(/\D/g, '');
  const found = words.length === 0 ? [] : all.filter((f) => {
    const text = `${f.what} ${f.name} ${f.detail}`.toLowerCase();
    return words.every((word) => text.includes(word)) || (/^[\d\s+-]{4,}$/.test(search) && digits.length >= 4 && f.detail.replace(/\D/g, '').includes(digits));
  }).slice(0, SHOWN);
  const open = (item: Found) => run(async () => {
    await item.open();
    onClose();
  });

  return (
    <Dialog title="Find" onClose={onClose} actions={<Button onClick={onClose}>Close</Button>}>
      <div
        onKeyDown={(event) => {
          const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
          if (event.key === 'Enter') {
            event.preventDefault();
            if (found[chosen]) void open(found[chosen]);
          } else if (step && found.length > 0) {
            event.preventDefault();
            setChosen((chosen + step + found.length) % found.length);
          }
        }}
      >
        <TextField
          label="Number, customer, phone or screen" hint="Arrow keys choose, Enter opens" selectOnMount value={search}
          onChange={(text) => { setSearch(text); setChosen(0); }}
        />
      </div>
      {error && <Notice tone="error">{error}.</Notice>}
      {words.length > 0 && found.length === 0 && <p role="status">Nothing found.</p>}
      <ul className="find">
        {found.map((item, i) => (
          <li key={item.key}>
            <button type="button" className={`find__item${i === chosen ? ' find__item--chosen' : ''}`} disabled={busy} onClick={() => void open(item)}>
              <span className="find__what">{item.what}</span>
              <span className="find__name">{item.name}</span>
              {item.detail && <span className="find__detail">{item.detail}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
