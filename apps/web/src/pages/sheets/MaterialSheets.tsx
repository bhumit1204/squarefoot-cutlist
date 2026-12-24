import { sheetType, type MaterialUsage, type Order, type SheetLayout } from '@squarefoot/core';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { StatCard } from '../../components/StatCard';
import { useUnits } from '../../state/useUnits';
import { percent } from '../../format';
import './MaterialSheets.css';
import { SheetDrawing } from './SheetDrawing';
import type { SheetFocus } from './usedIn';

const offcutColumns = (unit: string): Column[] => [
  { label: 'Sheet', numeric: true },
  { label: `Length (${unit})`, numeric: true },
  { label: `Width (${unit})`, numeric: true },
];

interface Props {
  usage: MaterialUsage;
  /** Only the sheets of this material. */
  sheets: SheetLayout[];
  /** With the size adjustments included. */
  order: Order;
  focus: SheetFocus | null;
  onFocus: (focus: SheetFocus) => void;
}

/** All sheets of one material, and the offcuts left over. */
export function MaterialSheets({ usage, sheets, order, focus, onFocus }: Props) {
  const { label: unit, size, sizesWithUnit } = useUnits();
  const material = sheetType(usage.materialId, order.settingsSnapshot)!;
  const isLaminate = order.settingsSnapshot.laminates.some((l) => l.id === material.id);
  const offcuts = sheets.flatMap((s) => s.offcuts.map((rect) => ({ ...rect, sheet: s.stockOffcut ? 'Offcut' : s.sheetNumber })));
  if (sheets.length === 0) return null;

  return (
    <Card
      title={[material.name, material.colour].filter(Boolean).join(', ')}
      description={
        `${isLaminate ? 'Sunmica. ' : ''}Sheet size ${sizesWithUnit(material.sheetLength, material.sheetWidth)}.` +
        (material.hasGrain ? ` ${isLaminate ? 'The pattern' : 'Grain'} runs from left to right.` : '')
      }
    >
      <div className="card-grid material-sheets__stats">
        <StatCard
          label="Sheets" icon="sheets" tone="blue" value={String(usage.sheets)}
          {...(sheets.length > usage.sheets && { note: `And ${sheets.length - usage.sheets} from stock offcuts` })}
        />
        <StatCard label={isLaminate ? 'Used' : 'Used for panels'} icon="used" tone="green" value={percent(usage.utilisation)} />
        <StatCard label="Wastage" icon="wastage" tone="amber" value={percent(usage.wastage)} note={`${percent(usage.usableOffcuts)} is usable offcuts`} />
      </div>
      <ol className="material-sheets__list">
        {sheets.map((sheet) => (
          <li key={sheet.sheetNumber} className="material-sheets__sheet">
            <h3>
              {sheet.stockOffcut
                ? `Offcut from stock, ${sizesWithUnit(sheet.stockOffcut.length, sheet.stockOffcut.width)}`
                : `Sheet ${sheet.sheetNumber} of ${usage.sheets}`}
            </h3>
            <SheetDrawing sheet={sheet} material={material} order={order} focus={focus} onFocus={onFocus} />
          </li>
        ))}
      </ol>
      {offcuts.length > 0 && (
        <div className="material-sheets__offcuts">
          <h3>Usable offcuts</h3>
          <DataTable caption={`Usable offcuts of ${material.name}`} columns={offcutColumns(unit)} lined>
            {offcuts.map((o, i) => (
              <tr key={i}>
                <td className="data-table__cell--numeric">{o.sheet}</td>
                <td className="data-table__cell--numeric">{size(o.length)}</td>
                <td className="data-table__cell--numeric">{size(o.width)}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}
    </Card>
  );
}
