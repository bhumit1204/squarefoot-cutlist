import { sheetType, type SheetStock, type StockMoveInput, type StockOffcut } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/Notice';
import { LengthField, NumberField } from '../../components/NumberField';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { api } from '../../state/api';
import { newRecord } from '../../state/records';
import { useSettings } from '../../state/SettingsContext';
import { useAction } from '../../state/useAction';

/** Sheets that were bought, or the real number after counting. */
export function StockDialog({ sheet, kind, onSaved, onClose }: {
  sheet: SheetStock; kind: StockMoveInput['kind']; onSaved: () => void; onClose: () => void;
}) {
  const bought = kind === 'bought';
  const [id] = useState(() => newRecord().id);
  const [sheets, setSheets] = useState(bought ? 1 : Math.max(sheet.sheets, 0));
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction();
  const save = () => run(async () => {
    await api('POST', '/stock/moves', { id, materialId: sheet.materialId, kind, sheets, note } satisfies StockMoveInput);
    onSaved();
    onClose();
  });
  return (
    <Dialog
      title={bought ? 'Sheets bought' : 'Correct the number'} description={`${sheet.name}. ${sheet.sheets} in stock now`} onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy} onClick={save}>{bought ? 'Add to stock' : 'Save'}</Button>
        </>
      }
    >
      <NumberField label={bought ? 'How many' : 'How many there are now'} autoFocus min={bought ? 1 : 0} max={100_000} value={sheets} onChange={setSheets} />
      <TextField label="Note" hint={bought ? 'Such as the supplier or their bill number' : 'Such as: counted, 2 damaged'} value={note} onChange={setNote} />
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}

/** From how many sheets on it is time to buy more. Only the owner sets it. */
export function LevelDialog({ sheet, onSaved, onClose }: { sheet: SheetStock; onSaved: () => void; onClose: () => void }) {
  const [warnBelow, setWarnBelow] = useState(sheet.warnBelow ?? 5);
  const { busy, error, run } = useAction();
  const save = (level: number | null) => run(async () => {
    await api('PUT', `/stock/levels/${sheet.materialId}`, { warnBelow: level });
    onSaved();
    onClose();
  });
  return (
    <Dialog
      title="When is it low?" onClose={onClose}
      description={`${sheet.name}. ${sheet.sheets} in stock now. You can also get a WhatsApp message, under My company, WhatsApp.`}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          {sheet.warnBelow !== undefined && <Button disabled={busy} onClick={() => void save(null)}>Don’t warn</Button>}
          <Button variant="primary" disabled={busy} onClick={() => void save(warnBelow)}>Save</Button>
        </>
      }
    >
      <NumberField label="Low with fewer sheets than" autoFocus min={1} max={100_000} value={warnBelow} onChange={setWarnBelow} />
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}

/** A leftover from before the stock was kept here. */
export function OffcutDialog({ sheets, onSaved, onClose }: { sheets: SheetStock[]; onSaved: () => void; onClose: () => void }) {
  const { settings } = useSettings();
  const known = sheets.filter((s) => sheetType(s.materialId, settings));
  const [offcut, setOffcut] = useState<StockOffcut>(() => ({ id: newRecord().id, materialId: known[0]?.materialId ?? '', length: 600, width: 600 }));
  const { busy, error, run } = useAction();
  const type = sheetType(offcut.materialId, settings);
  const most = type ? Math.max(type.sheetLength, type.sheetWidth) : 1;
  const save = () => run(async () => {
    await api('POST', '/stock/offcuts', offcut);
    onSaved();
    onClose();
  });
  return (
    <Dialog
      title="Add offcut" onClose={onClose}
      actions={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy || !type} onClick={save}>Add offcut</Button></>}
    >
      <SelectField
        label="Board or sunmica" value={offcut.materialId} options={known.map((s) => ({ value: s.materialId, label: s.name }))}
        onChange={(materialId) => setOffcut({ ...offcut, materialId })}
      />
      <div className="form-grid">
        <LengthField label="Along the grain" min={1} max={most} value={offcut.length} onChange={(length) => setOffcut({ ...offcut, length })} />
        <LengthField label="Across the grain" min={1} max={most} value={offcut.width} onChange={(width) => setOffcut({ ...offcut, width })} />
      </div>
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}
