import type { MaterialUsage, Order, SheetLayout } from '@squarefoot/core';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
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
  const productName = (id: string | null) => order.products.find((p) => p.id === id)?.name;
  const offcuts = sheets.flatMap((s) => s.offcuts.map((rect) => ({ ...rect, sheet: s.sheetNumber })));
  if (sheets.length === 0) return null;

  return (
    <Card
      title={[material.name, material.colour].filter(Boolean).join(', ')}
      description={
        `${usage.sheets} ${usage.sheets === 1 ? 'sheet' : 'sheets'} of ${material.sheetLength} × ${material.sheetWidth} mm. ` +
        `Used ${percent(usage.utilisation)}, wastage ${percent(usage.wastage)}, of which ${percent(usage.usableOffcuts)} is usable offcuts.` +
        (material.hasGrain ? ' Grain runs from left to right.' : '')
      }
    >
      <ol className="material-sheets__list">
        {sheets.map((sheet) => (
          <li key={sheet.sheetNumber} className="material-sheets__sheet">
            <h3>Sheet {sheet.sheetNumber} of {sheets.length}</h3>
            <SheetDrawing sheet={sheet} material={material} panels={order.panels} productName={productName} />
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
