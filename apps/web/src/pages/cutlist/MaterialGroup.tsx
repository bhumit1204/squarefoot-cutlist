import {
  cutSize, FACES, formatDecimal, hasGrain, hasSplitBack, panelProblem, sizeAdjustmentFor, sqftHundredths, type GrainDirection, type Panel,
} from '@squarefoot/core';
import { Badge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { useJob } from '../../state/JobContext';
import { useUnits } from '../../state/useUnits';
import { EdgeDiagram } from './EdgeDiagram';
import './MaterialGroup.css';

const COLUMNS: Column[] = [
  { label: 'Part', size: 'wide' },
  { label: 'Qty', numeric: true },
  { label: 'Length', numeric: true },
  { label: 'Width', numeric: true },
  { label: 'Cut size', numeric: true },
  { label: 'Grain' },
  { label: 'Edge band' },
];
const GRAIN: Record<GrainDirection, string> = { length: 'Length', width: 'Width', none: 'None' };

interface Props {
  materialId: string;
  /** With the size adjustment included. */
  panels: Panel[];
  /** Without it the list can only be read. */
  onEdit: ((panel: Panel) => void) | undefined;
}

/** All panels of one material. */
export function MaterialGroup({ materialId, panels, onEdit }: Props) {
  const { order } = useJob();
  const { materials, laminates, edgeBands, rules } = order.settingsSnapshot;
  const { size, sizes, withUnit } = useUnits();
  const material = materials.find((m) => m.id === materialId);
  const adjust = sizeAdjustmentFor(order, materialId);
  const isAdjusted = adjust.length !== 0 || adjust.width !== 0;

  const count = panels.reduce((n, p) => n + p.quantity, 0);
  const area = panels.reduce((n, p) => n + p.quantity * sqftHundredths(p.length, p.width), 0);
  const productName = ({ productId, belongsTo }: Panel) => {
    const nameOf = (id: string) => order.products.find((p) => p.id === id)?.name;
    if (productId !== null) return nameOf(productId);
    const name = belongsTo && nameOf(belongsTo.productId);
    if (!name) return 'Added by hand';
    const part = order.panels.find((p) => p.productId === belongsTo.productId && p.partKey === belongsTo.partKey)?.name;
    return `${name}${part ? `, with: ${part}` : ''}. Added by hand`;
  };
  // Only shown in jobs with sunmica, to keep the list simple.
  const hasLaminate = order.panels.some((p) => FACES.some((face) => p.faces?.[face]));
  const facesText = ({ faces = {} }: Panel) => {
    const nameOf = (id: string) => {
      const item = laminates.find((l) => l.id === id);
      return item ? [item.name, item.colour].filter(Boolean).join(', ') : 'Choose again';
    };
    if (faces.outer && faces.outer === faces.inner) return [`Both: ${nameOf(faces.outer)}`];
    const lines = [faces.outer && `Outer: ${nameOf(faces.outer)}`, faces.inner && `Inner: ${nameOf(faces.inner)}`].filter((x) => x !== undefined);
    return lines.length > 0 ? lines : ['None'];
  };

  /** Done by the app, so not marked as edited. */
  const isSplitBack = (panel: Panel) => {
    const product = panel.partKey === 'back' && order.products.find((p) => p.id === panel.productId);
    return product && hasSplitBack(product, order.settingsSnapshot);
  };

  const cutSizeText = (panel: Panel) => {
    if (panelProblem(panel, order.settingsSnapshot)) return '–';
    const { length, width } = cutSize(panel, edgeBands, rules);
    return sizes(length, width);
  };
  const signed = (mm: number) => (mm > 0 ? `+${withUnit(mm)}` : withUnit(mm));

  return (
    <Card
      title={material ? [material.name, material.colour].filter(Boolean).join(', ') : 'Choose a material'}
      description={`${count} panels, ${formatDecimal(area, 2)} sq.ft.`}
      aside={isAdjusted && <Badge tone="warning">{`Adjusted: length ${signed(adjust.length)}, width ${signed(adjust.width)}`}</Badge>}
    >
      <DataTable caption={`Panels in ${material?.name ?? 'a deleted material'}`} columns={hasLaminate ? [...COLUMNS, { label: 'Sunmica' }] : COLUMNS} lined>
        {panels.map((panel) => (
          // The whole row can be clicked. The button in it is for the keyboard and screen readers.
          <tr
            key={panel.id} className={onEdit && 'material-group__row'}
            onClick={onEdit && ((event) => {
              // The dialog puts the focus back here when it closes.
              event.currentTarget.querySelector('button')?.focus();
              onEdit(panel);
            })}
          >
            <td>
              {onEdit ? (
                <button type="button" className="material-group__name" aria-label={`Edit ${panel.name}, ${productName(panel)}`}>
                  {panel.name}
                </button>
              ) : <span className="material-group__name">{panel.name}</span>}{' '}
              {panel.source === 'edited' && !isSplitBack(panel) && <Badge>Edited</Badge>}
              <div className="data-table__sub">{productName(panel)}</div>
            </td>
            <td className="data-table__cell--numeric">{panel.quantity}</td>
            <td className="data-table__cell--numeric">{size(panel.length)}</td>
            <td className="data-table__cell--numeric">{size(panel.width)}</td>
            <td className="data-table__cell--numeric material-group__cut-size">{cutSizeText(panel)}</td>
            <td>{GRAIN[hasGrain(panel, order.settingsSnapshot) ? panel.grain : 'none']}</td>
            <td><EdgeDiagram edges={panel.edges} edgeBands={edgeBands} /></td>
            {hasLaminate && <td className="material-group__faces">{facesText(panel).map((line) => <div key={line}>{line}</div>)}</td>}
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}
