import type { MaterialUsage, Order, SheetLayout } from '@squarefoot/core';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { StatCard } from '../../components/StatCard';
import { percent } from '../../format';
import './MaterialSheets.css';
import { SheetDrawing } from './SheetDrawing';

const OFFCUT_COLUMNS: Column[] = [
  { label: 'Sheet', numeric: true },
  { label: 'Length (mm)', numeric: true },
  { label: 'Width (mm)', numeric: true },
];

interface Props {
  usage: MaterialUsage;
  /** Only the sheets of this material. */
  sheets: SheetLayout[];
  /** With the size adjustments included. */
  order: Order;
}

/** All sheets of one material, and the offcuts left over. */
export function MaterialSheets({ usage, sheets, order }: Props) {
  const material = order.settingsSnapshot.materials.find((m) => m.id === usage.materialId)!;
  const offcuts = sheets.flatMap((s) => s.offcuts.map((rect) => ({ ...rect, sheet: s.sheetNumber })));
  if (sheets.length === 0) return null;

  return (
    <Card
      title={[material.name, material.colour].filter(Boolean).join(', ')}
      description={
        `Sheet size ${material.sheetLength} × ${material.sheetWidth} mm.` +
        (material.hasGrain ? ' Grain runs from left to right.' : '')
      }
    >
      <div className="card-grid material-sheets__stats">
        <StatCard label="Sheets" icon="sheets" tone="blue" value={String(usage.sheets)} />
        <StatCard label="Used for panels" icon="used" tone="green" value={percent(usage.utilisation)} />
        <StatCard label="Wastage" icon="wastage" tone="amber" value={percent(usage.wastage)} note={`${percent(usage.usableOffcuts)} is usable offcuts`} />
      </div>
      <ol className="material-sheets__list">
        {sheets.map((sheet) => (
          <li key={sheet.sheetNumber} className="material-sheets__sheet">
            <h3>Sheet {sheet.sheetNumber} of {sheets.length}</h3>
            <SheetDrawing sheet={sheet} material={material} order={order} />
          </li>
        ))}
      </ol>
      {offcuts.length > 0 && (
        <div className="material-sheets__offcuts">
          <h3>Usable offcuts</h3>
          <DataTable caption={`Usable offcuts of ${material.name}`} columns={OFFCUT_COLUMNS} lined>
            {offcuts.map((o, i) => (
              <tr key={i}>
                <td className="data-table__cell--numeric">{o.sheet}</td>
                <td className="data-table__cell--numeric">{o.length}</td>
                <td className="data-table__cell--numeric">{o.width}</td>
              </tr>
            ))}
          </DataTable>
        </div>
      )}
    </Card>
  );
}
