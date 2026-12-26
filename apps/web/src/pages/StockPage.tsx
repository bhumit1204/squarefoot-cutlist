import { isLow, type OffcutInStock, type SheetStock, type Stock, type StockMove, type StockMoveInput } from '@squarefoot/core';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { DataTable, type Column } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { Tabs } from '../components/Tabs';
import { dateAndTime } from '../format';
import { goTo, usePagePart } from '../routes';
import { api, messageOf } from '../state/api';
import { useSession } from '../state/SessionContext';
import { useAction } from '../state/useAction';
import { useUnits } from '../state/useUnits';
import { LevelDialog, OffcutDialog, StockDialog } from './stock/StockDialogs';

/** Whole sheets, leftovers, and what happened to them. */
export function StockPage() {
  const [data, setData] = useState<{ stock: Stock; moves: StockMove[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const part = usePagePart();
  const load = useCallback(() => {
    Promise.all([api<Stock>('GET', '/stock'), api<StockMove[]>('GET', '/stock/moves')])
      .then(([stock, moves]) => { setData({ stock, moves }); setError(null); }, (e) => setError(messageOf(e)));
  }, []);
  useEffect(load, [load]);
  const selected = ['offcuts', 'history'].includes(part) ? part : 'sheets';

  return (
    <>
      <PageHeader title="Stock" description="Sheets leave the stock when a job is marked as cut on the Sheet layout screen." />
      {error && <Notice tone="error">{error}.</Notice>}
      {!error && !data && <p role="status">Loading…</p>}
      {data && (
        <Tabs
          label="Stock" selected={selected} onSelect={(id) => goTo('stock', id)}
          tabs={[{ id: 'sheets', label: 'Sheets' }, { id: 'offcuts', label: 'Offcuts', note: String(data.stock.offcuts.length) }, { id: 'history', label: 'History' }]}
        >
          {selected === 'sheets' && <Sheets sheets={data.stock.sheets} onChanged={load} />}
          {selected === 'offcuts' && <Offcuts stock={data.stock} onChanged={load} />}
          {selected === 'history' && <History moves={data.moves} />}
        </Tabs>
      )}
    </>
  );
}

const SHEET_COLUMNS: Column[] = [{ label: 'Board or sunmica', size: 'wide' }, { label: 'In stock', numeric: true }, { label: 'Actions', hideLabel: true }];

function Sheets({ sheets, onChanged }: { sheets: SheetStock[]; onChanged: () => void }) {
  const { isOwner } = useSession();
  const [open, setOpen] = useState<{ sheet: SheetStock; kind: StockMoveInput['kind'] } | null>(null);
  const [levelOf, setLevelOf] = useState<SheetStock | null>(null);
  const low = sheets.filter(isLow);
  return (
    <Card title="Sheets" description="Enter what you buy. If a number is wrong, count the sheets and correct it.">
      <div className="stack">
        {low.length > 0 && <Notice tone="warning">Time to buy: {low.map((s) => s.name).join('; ')}.</Notice>}
        <DataTable caption="Sheets in stock" columns={SHEET_COLUMNS} lined>
          {sheets.map((sheet) => (
            <tr key={sheet.materialId}>
              <td>{sheet.name}{sheet.warnBelow !== undefined && <><br />Low below {sheet.warnBelow}</>}</td>
              <td className="data-table__cell--numeric">
                {sheet.sheets < 0 ? <Badge tone="warning">{sheet.sheets}, please count</Badge> : <strong>{sheet.sheets}</strong>}
                {sheet.sheets >= 0 && isLow(sheet) && <> <Badge tone="warning">Low</Badge></>}
              </td>
              <td className="data-table__cell--numeric">
                <div className="row row--end">
                  {isOwner && <Button aria-label={`Alert: ${sheet.name}`} onClick={() => setLevelOf(sheet)}>Alert</Button>}
                  <Button aria-label={`Bought: ${sheet.name}`} onClick={() => setOpen({ sheet, kind: 'bought' })}>Bought</Button>
                  <Button aria-label={`Correct: ${sheet.name}`} onClick={() => setOpen({ sheet, kind: 'counted' })}>Correct</Button>
                </div>
              </td>
            </tr>
          ))}
        </DataTable>
      </div>
      {levelOf && <LevelDialog sheet={levelOf} onClose={() => setLevelOf(null)} onSaved={onChanged} />}
      {open && <StockDialog sheet={open.sheet} kind={open.kind} onClose={() => setOpen(null)} onSaved={onChanged} />}
    </Card>
  );
}

const OFFCUT_COLUMNS: Column[] = [
  { label: 'Board or sunmica', size: 'wide' }, { label: 'Size, along the grain first' }, { label: 'From' }, { label: 'Actions', hideLabel: true },
];

function Offcuts({ stock, onChanged }: { stock: Stock; onChanged: () => void }) {
  const { sizesWithUnit } = useUnits();
  const [adding, setAdding] = useState(false);
  const { busy, error, run } = useAction();
  const remove = (offcut: OffcutInStock) => {
    if (!window.confirm(`Remove this offcut of ${sizesWithUnit(offcut.length, offcut.width)} from stock?`)) return;
    void run(async () => {
      await api('DELETE', `/stock/offcuts/${offcut.id}`);
      onChanged();
    });
  };
  return (
    <Card
      title="Offcuts" description="Added when a job is marked as cut. The Sheet layout screen offers those that fit a job."
      aside={<Button onClick={() => setAdding(true)}>Add offcut</Button>}
    >
      {error && <Notice tone="error">{error}.</Notice>}
      {stock.offcuts.length === 0 ? <EmptyState title="No offcuts yet">Mark a job as cut, or add one that you already have.</EmptyState> : (
        <DataTable caption="Offcuts in stock" columns={OFFCUT_COLUMNS} lined>
          {stock.offcuts.map((o) => (
            <tr key={o.id}>
              <td>{o.materialName}</td>
              <td>{sizesWithUnit(o.length, o.width)}</td>
              <td>{o.fromJob ?? 'By hand'}</td>
              <td className="data-table__cell--numeric">
                <Button disabled={busy} aria-label={`Remove offcut ${o.materialName}, ${sizesWithUnit(o.length, o.width)}`} onClick={() => remove(o)}>Remove</Button>
              </td>
            </tr>
          ))}
        </DataTable>
      )}
      {adding && <OffcutDialog sheets={stock.sheets} onClose={() => setAdding(false)} onSaved={onChanged} />}
    </Card>
  );
}

const MOVE_COLUMNS: Column[] = [
  { label: 'When' }, { label: 'Board or sunmica', size: 'wide' }, { label: 'What', size: 'wide' }, { label: 'By' }, { label: 'Sheets', numeric: true },
];
const MOVE_NAMES: Record<StockMove['kind'], string> = { bought: 'Bought', counted: 'Corrected', cut: 'Cut', notCut: 'Put back' };

function History({ moves }: { moves: StockMove[] }) {
  if (moves.length === 0) return <EmptyState title="Nothing yet">What is bought, corrected and cut is listed here.</EmptyState>;
  return (
    <Card title="History" description="The last 200 changes.">
      <DataTable caption="Changes to the stock" columns={MOVE_COLUMNS} lined>
        {moves.map((m) => (
          <tr key={m.id}>
            <td>{dateAndTime(m.createdAt)}</td>
            <td>{m.name}</td>
            <td>{[MOVE_NAMES[m.kind], m.jobNumber, m.note].filter(Boolean).join(', ')}</td>
            <td>{m.createdBy}</td>
            <td className="data-table__cell--numeric">{m.sheets > 0 ? `+${m.sheets}` : m.sheets}</td>
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}
