import { fittingOffcuts, type JobCut, type OptimizeResult, type Order, type Stock } from '@squarefoot/core';
import { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { Checkbox } from '../../components/Checkbox';
import { Notice } from '../../components/Notice';
import { dateAndTime } from '../../format';
import { api, messageOf } from '../../state/api';
import { useJob } from '../../state/JobContext';
import { saveQueue } from '../../state/saveQueue';
import { useAction } from '../../state/useAction';
import { useUnits } from '../../state/useUnits';
import './StockCard.css';

const SHOWN = 6;
const sheetsText = (n: number) => `${n} ${n === 1 ? 'sheet' : 'sheets'}`;

/** What the job needs from stock, the leftovers it could use, and marking it as cut. */
export function StockCard({ result, plain, order }: { result: OptimizeResult; plain: OptimizeResult; order: Order }) {
  // The job has a new choice at once, and `order` only when its layout is worked out.
  const { order: job, updateOrder, savedVersion } = useJob();
  const { sizesWithUnit } = useUnits();
  const [stock, setStock] = useState<Stock | null>(null);
  const [cut, setCut] = useState<JobCut | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const { busy, error, run } = useAction();

  const load = useCallback(async () => {
    try {
      const [now, state] = await Promise.all([api<Stock>('GET', '/stock'), api<{ cut: JobCut | null }>('GET', `/jobs/${order.id}/cut`)]);
      setStock(now);
      setCut(state.cut);
      setFailed(null);
    } catch (e) {
      setFailed(messageOf(e));
    }
  }, [order.id]);
  useEffect(() => void load(), [load]);

  if (failed) return <Notice tone="error">The stock could not be loaded: {failed}.</Notice>;
  if (!stock) return null;

  const markAsCut = () => {
    if (!window.confirm('Mark this job as cut? Its sheets leave the stock, and its usable offcuts are added.')) return;
    void run(async () => {
      if (!(await saveQueue.flush())) throw new Error('The last changes to this job aren’t saved yet. Try again in a moment');
      await api('POST', `/jobs/${order.id}/cut`, { version: savedVersion() });
      await load();
    });
  };
  const undo = () => {
    if (!window.confirm('Put the sheets and offcuts of this job back in stock?')) return;
    void run(async () => {
      await api('DELETE', `/jobs/${order.id}/cut`);
      await load();
    });
  };

  if (cut) {
    return (
      <div className="stock-card no-print">
        <Card
          title="Stock"
          aside={<Button disabled={busy} onClick={undo}>Not cut after all</Button>}
        >
          <p>
            <Badge tone="success">Cut</Badge> Marked by {cut.by} on {dateAndTime(cut.at)}.{' '}
            {cut.sheets.map((s) => `${sheetsText(s.sheets)} of ${s.name}`).join(', ') || 'No sheets'}
            {cut.offcutsUsed > 0 && ` and ${cut.offcutsUsed} ${cut.offcutsUsed === 1 ? 'offcut' : 'offcuts'}`} left the stock.{' '}
            {cut.offcutsKept > 0 && `${cut.offcutsKept} usable ${cut.offcutsKept === 1 ? 'offcut was' : 'offcuts were'} added.`}
          </p>
          {savedVersion() > cut.version && (
            <p className="stock-card__hint">The job was changed after that. If more is cut, choose “Not cut after all” and mark it again.</p>
          )}
          {error && <Notice tone="error">{error}.</Notice>}
        </Card>
      </div>
    );
  }

  const chosen = job.stockOffcuts ?? [];
  const isWorking = JSON.stringify(chosen) !== JSON.stringify(order.stockOffcuts ?? []);
  const gone = chosen.filter((c) => !stock.offcuts.some((o) => o.id === c.id));
  // The largest first
  const fitting = fittingOffcuts(order.panels, order.settingsSnapshot, stock.offcuts);
  const listed = showAll ? fitting : fitting.filter((o, i) => i < SHOWN || chosen.some((c) => c.id === o.id));
  const choose = (next: typeof chosen) => updateOrder({ stockOffcuts: next });
  const isUsed = (id: string) => result.sheets.some((s) => s.stockOffcut?.id === id);
  const count = (r: OptimizeResult) => r.sheets.filter((s) => !s.stockOffcut).length;
  const saved = count(plain) - count(result);
  const needs = result.perMaterial.filter((m) => m.sheets > 0).map((m) => {
    const known = stock.sheets.find((s) => s.materialId === m.materialId);
    return { id: m.materialId, name: known?.name ?? 'Removed from Setup', needed: m.sheets, have: known?.sheets ?? 0 };
  });

  return (
    <div className="stock-card no-print">
      <Card title="Stock" aside={<Button variant="primary" disabled={busy || isWorking || gone.length > 0} onClick={markAsCut}>Mark as cut</Button>}>
        <ul className="stock-card__needs">
          {needs.map(({ id, name, needed, have }) => (
            <li key={id}>
              {name}: needs {sheetsText(needed)},{' '}
              {have >= needed ? <span>{have} in stock</span> : <Badge tone="warning">{Math.max(have, 0)} in stock, {needed - Math.max(have, 0)} short</Badge>}
            </li>
          ))}
        </ul>
        {gone.length > 0 && (
          <Notice tone="warning" action={<Button onClick={() => choose(chosen.filter((c) => !gone.includes(c)))}>Take off</Button>}>
            {gone.length === 1 ? 'An offcut chosen for this job isn’t' : `${gone.length} offcuts chosen for this job aren’t`} in stock any more.
          </Notice>
        )}
        {fitting.length > 0 && (
          <fieldset className="stock-card__offcuts">
            <legend>Offcuts in stock that fit this job</legend>
            <div className="stock-card__list">
              {listed.map((o) => {
                const isChosen = chosen.some((c) => c.id === o.id);
                return (
                  <div key={o.id}>
                    <Checkbox
                      label={`${o.materialName}, ${sizesWithUnit(o.length, o.width)}`} checked={isChosen}
                      onChange={(on) => choose(on
                        ? [...chosen, { id: o.id, materialId: o.materialId, length: o.length, width: o.width }]
                        : chosen.filter((c) => c.id !== o.id))}
                    />
                    <p className="stock-card__hint">
                      {isChosen && !isWorking && !isUsed(o.id) ? 'Not needed, as the others have room for everything' : o.fromJob ? `From ${o.fromJob}` : 'Added by hand'}
                    </p>
                  </div>
                );
              })}
            </div>
            {listed.length < fitting.length && <Button onClick={() => setShowAll(true)}>Show all {fitting.length}</Button>}
            {chosen.length > 0 && gone.length === 0 && !isWorking && (
              <p className="stock-card__hint">
                {saved > 0 ? `Saves ${sheetsText(saved)}.` : 'Saves no whole sheet, but leaves larger offcuts on the new ones.'} The customer’s price stays the same.
              </p>
            )}
          </fieldset>
        )}
        {error && <Notice tone="error">{error}.</Notice>}
      </Card>
    </div>
  );
}
