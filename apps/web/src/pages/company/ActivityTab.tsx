import type { ActivityEntry } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { EmptyState } from '../../components/EmptyState';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { dateAndTime } from '../../format';
import { api, messageOf } from '../../state/api';

const COLUMNS: Column[] = [{ label: 'When' }, { label: 'Who' }, { label: 'What', size: 'wide' }];

/** Who did what, the newest first. */
export function ActivityTab() {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  useEffect(() => void api<ActivityEntry[]>('GET', '/activity').then(setEntries, (e) => setError(messageOf(e))), []);
  if (error) return <Notice tone="error">{error}.</Notice>;
  if (!entries) return <p role="status">Loading…</p>;
  if (entries.length === 0) return <EmptyState title="Nothing yet">Bills, payments, stock and changes to users are listed here from now on.</EmptyState>;
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = entries.filter((e) => words.every((word) => `${e.by} ${e.text}`.toLowerCase().includes(word)));
  return (
    <Card title="Activity" description="Who did what, for more than a year. The last 300 are shown. Work on the same job is listed once a day.">
      <div className="stack">
        <TextField label="Find" hint="A person, customer or number" value={search} onChange={setSearch} />
        <DataTable caption="Activity" columns={COLUMNS} lined>
          {shown.map((e, i) => (
            <tr key={i}>
              <td className="billing__date">{dateAndTime(e.at)}</td>
              <td>{e.by}</td>
              <td>{e.text[0]!.toUpperCase() + e.text.slice(1)}</td>
            </tr>
          ))}
        </DataTable>
        {shown.length === 0 && <p>Nothing found.</p>}
      </div>
    </Card>
  );
}
