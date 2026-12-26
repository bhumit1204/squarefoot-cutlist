import { availableMaterials, indianDate, planImport, type ImportPlan, type ImportRow, type StartData } from '@squarefoot/core';
import { useRef, useState } from 'react';
import { Badge } from '../components/Badge';
import { Button, LinkButton } from '../components/Button';
import { Card } from '../components/Card';
import { DataTable, type Column } from '../components/DataTable';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { makeExcelFile, readExcelFile, saveFile } from '../excelFile';
import { pageLink, usePagePart } from '../routes';
import { api } from '../state/api';
import { useJob } from '../state/JobContext';
import { newRecord } from '../state/records';
import { saveQueue } from '../state/saveQueue';
import { useSettings } from '../state/SettingsContext';
import { useAction } from '../state/useAction';
import './ImportPage.css';

const COLUMNS: Column[] = [{ label: 'Sheet and row' }, { label: 'Name', size: 'wide' }, { label: 'Result' }, { label: 'Details', size: 'wide' }];
const KINDS = {
  problem: { label: 'Can’t be used', tone: 'error' }, new: { label: 'New', tone: 'success' }, changed: { label: 'Changed', tone: 'warning' },
} as const;
const SHOWN = 100;
const rowsText = (n: number) => `${n} ${n === 1 ? 'row' : 'rows'}`;

interface Read {
  fileName: string;
  plan: ImportPlan;
  /** What it was compared with. */
  now: StartData;
}

/** Fills Setup, the customers and the products list from an Excel file. Shows what would change first. */
export function ImportPage() {
  const isGuide = usePagePart() === 'guide';
  const { order, receiveLists } = useJob();
  const { receive: receiveSettings } = useSettings();
  const { busy, error, run } = useAction();
  const [read, setRead] = useState<Read | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  /** As it is on the server, with everything that was typed here. */
  const loadNow = async () => {
    if (!(await saveQueue.flush())) throw new Error('The last changes aren’t saved yet. Try again in a moment');
    return api<StartData>('GET', '/start');
  };
  const download = () => run(async () => saveFile(await makeExcelFile(await loadNow()), `squarefoot-lists-${indianDate(new Date())}.xlsx`));
  const check = (file: File) => run(async () => {
    setRead(null);
    setDone(null);
    const [sheets, now] = await Promise.all([readExcelFile(file), loadNow()]);
    setRead({ fileName: file.name, now, plan: planImport(sheets, now, availableMaterials(order.materials, now.settings), newRecord) });
  });
  const save = ({ plan: { settings, customers, catalogue, rows }, now }: Read) => run(async () => {
    const { version } = await api<{ version: number }>('POST', '/import', { settings, version: now.settingsVersion, customers, catalogue });
    const fresh = await api<StartData>('GET', '/start');
    receiveSettings(fresh.settings, version);
    receiveLists(fresh);
    setRead(null);
    setDone(`${rowsText(count(rows, 'new') + count(rows, 'changed'))} imported.`);
  });

  return (
    <>
      <PageHeader
        title="Import from Excel" description="Prices, boards, sunmica, hardware, customers and products, all at once."
        actions={<LinkButton variant="secondary" href={isGuide ? pageLink('guide', 'prices') : pageLink('settings')}>{isGuide ? 'Back to guided setup' : 'Back to Setup'}</LinkButton>}
      />
      {error && <Notice tone="error">{error}.</Notice>}
      {done && <p className="import__done" role="status"><Badge tone="success">Done</Badge> {done} New jobs use it from now on. Bills, quotations and jobs that were made already keep their prices.</p>}
      <Card title="1. Get the file" description="It has a sheet for each list, filled in with what you have now. Change prices in it, and add rows below. Leave the headings as they are.">
        <Button disabled={busy} onClick={() => void download()}>Download the Excel file</Button>
      </Card>
      <Card title="2. Choose the file when it is ready" description="You see what will change first. Nothing is saved yet. An empty cell leaves things as they are, and a row that you take out deletes nothing.">
        <input
          ref={input} className="visually-hidden" type="file" accept=".xlsx,.xls" aria-label="Excel file" tabIndex={-1}
          onChange={(event) => {
            const [file] = event.target.files ?? [];
            // So that the same file can be chosen again after a correction
            event.target.value = '';
            if (file) void check(file);
          }}
        />
        <Button variant={read ? 'secondary' : 'primary'} disabled={busy} onClick={() => input.current?.click()}>{read ? 'Choose another file' : 'Choose the Excel file'}</Button>
      </Card>
      {read && <Check key={read.now.settingsVersion + read.fileName} read={read} busy={busy} onSave={() => void save(read)} />}
    </>
  );
}

const count = (rows: ImportRow[], kind: ImportRow['kind']) => rows.filter((r) => r.kind === kind).length;

function Check({ read: { fileName, plan }, busy, onSave }: { read: Read; busy: boolean; onSave: () => void }) {
  const [showAll, setShowAll] = useState(false);
  const { rows, notes } = plan;
  const usable = count(rows, 'new') + count(rows, 'changed');
  const problems = count(rows, 'problem');
  // What has to be looked at comes first.
  const listed = (['problem', 'changed', 'new'] as const).flatMap((kind) => rows.filter((r) => r.kind === kind));
  const shown = showAll ? listed : listed.slice(0, SHOWN);

  return (
    <Card
      title="3. Check and import" description={fileName}
      aside={<Button variant="primary" disabled={busy || usable === 0} onClick={onSave}>{usable === 0 ? 'Nothing to import' : `Import ${rowsText(usable)}`}</Button>}
    >
      <div className="stack">
        <p role="status">
          <strong>{count(rows, 'new')} new, {count(rows, 'changed')} changed, {count(rows, 'same')} the same as now.</strong>
          {problems > 0 && ` ${rowsText(problems)} can’t be used and will be left out. You can correct them in Excel and choose the file again.`}
        </p>
        {notes.map((note) => <Notice key={note} tone="warning">{note}</Notice>)}
        {listed.length > 0 && (
          <DataTable caption="What will change" columns={COLUMNS} lined>
            {shown.map((r) => (
              <tr key={`${r.sheet} ${r.row}`}>
                <td className="import__place">{r.sheet}, {r.row}</td>
                <td>{r.name || '–'}</td>
                <td>{r.kind !== 'same' && <Badge tone={KINDS[r.kind].tone}>{KINDS[r.kind].label}</Badge>}</td>
                <td>{r.detail}</td>
              </tr>
            ))}
          </DataTable>
        )}
        {shown.length < listed.length && <div><Button onClick={() => setShowAll(true)}>Show all {listed.length}</Button></div>}
      </div>
    </Card>
  );
}
