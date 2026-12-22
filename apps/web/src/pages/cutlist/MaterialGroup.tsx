import {
  cutSize, formatDecimal, panelProblem, setSizeAdjustment, sizeAdjustmentFor, sqftHundredths,
  type GrainDirection, type Panel, type PanelEdges,
} from '@squarefoot/core';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { NumberField } from '../../components/NumberField';
import { useJob } from '../../state/JobContext';
import './MaterialGroup.css';

const COLUMNS: Column[] = [
  { label: 'Part', size: 'wide' },
  { label: 'Qty', numeric: true },
  { label: 'Length', numeric: true },
  { label: 'Width', numeric: true },
  { label: 'Cut size', numeric: true },
  { label: 'Grain' },
  { label: 'L1', numeric: true },
  { label: 'L2', numeric: true },
  { label: 'W1', numeric: true },
  { label: 'W2', numeric: true },
  { label: 'Actions', hideLabel: true },
];
const SIDES: (keyof PanelEdges)[] = ['l1', 'l2', 'w1', 'w2'];
const GRAIN: Record<GrainDirection, string> = { length: 'Length', width: 'Width', none: 'None' };
const ADJUST = { min: -100, max: 100 };

interface Props {
  materialId: string;
  /** With the size adjustment included. */
  panels: Panel[];
  onEdit: (panel: Panel) => void;
}

/** All panels of one material. */
export function MaterialGroup({ materialId, panels, onEdit }: Props) {
  const { order, updateOrder } = useJob();
  const { materials, edgeBands, rules } = order.settingsSnapshot;
  const material = materials.find((m) => m.id === materialId);
  const adjust = sizeAdjustmentFor(order, materialId);
  const isAdjusted = adjust.length !== 0 || adjust.width !== 0;

  const count = panels.reduce((n, p) => n + p.quantity, 0);
  const area = panels.reduce((n, p) => n + p.quantity * sqftHundredths(p.length, p.width), 0);
  const productName = (id: string | null) =>
    id === null ? 'Added by hand' : order.products.find((p) => p.id === id)?.name;
  const change = (changes: Partial<typeof adjust>) =>
    updateOrder(setSizeAdjustment(order, { materialId, ...adjust, ...changes }));

  const cutSizeText = (panel: Panel) => {
    if (panelProblem(panel, order.settingsSnapshot)) return '–';
    const { length, width } = cutSize(panel, edgeBands, rules);
    return `${length} × ${width}`;
  };
  const bandText = (id: string | undefined) => {
    if (!id) return '–';
    const band = edgeBands.find((b) => b.id === id);
    return band ? formatDecimal(band.thickness, 3) : '?';
  };

  return (
    <Card
      title={material ? [material.name, material.colour].filter(Boolean).join(', ') : 'Choose a material'}
      description={`${count} panels, ${formatDecimal(area, 2)} sq.ft.`}
      aside={isAdjusted && <Badge tone="warning">Sizes adjusted</Badge>}
    >
      <DataTable caption={`Panels in ${material?.name ?? 'a deleted material'}`} columns={COLUMNS} lined>
        {panels.map((panel) => (
          <tr key={panel.id}>
            <td>
              {panel.name} {panel.source === 'edited' && <Badge>Edited</Badge>}
              <div className="data-table__sub">{productName(panel.productId)}</div>
            </td>
            <td className="data-table__cell--numeric">{panel.quantity}</td>
            <td className="data-table__cell--numeric">{panel.length}</td>
            <td className="data-table__cell--numeric">{panel.width}</td>
            <td className="data-table__cell--numeric material-group__cut-size">{cutSizeText(panel)}</td>
            <td>{GRAIN[material?.hasGrain === false ? 'none' : panel.grain]}</td>
            {SIDES.map((side) => (
              <td key={side} className="data-table__cell--numeric" title={edgeBands.find((b) => b.id === panel.edges[side])?.name}>
                {bandText(panel.edges[side])}
              </td>
            ))}
            <td className="no-print">
              <Button aria-label={`Edit ${panel.name}, ${productName(panel.productId)}`} onClick={() => onEdit(panel)}>Edit</Button>
            </td>
          </tr>
        ))}
      </DataTable>
      {material && (
        <fieldset className="material-group__adjust no-print">
          <legend className="material-group__adjust-title">Adjust every panel in this material</legend>
          <div className="form-grid">
            <NumberField label="Length (± mm)" hint="Such as -2 to make all 2 mm shorter" {...ADJUST} value={adjust.length} onChange={(length) => change({ length })} />
            <NumberField label="Width (± mm)" hint="0 for no change" {...ADJUST} value={adjust.width} onChange={(width) => change({ width })} />
          </div>
        </fieldset>
      )}
    </Card>
  );
}
