import { blanksOf, panelProblem, type Panel } from '@squarefoot/core';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { useJob } from '../../state/JobContext';
import { useUnits } from '../../state/useUnits';

const COLUMNS: Column[] = [
  { label: 'Goes on', size: 'wide' },
  { label: 'Side' },
  { label: 'Qty', numeric: true },
  { label: 'Cut size', numeric: true },
];

/** The sunmica pieces to cut, by laminate. */
export function LaminateCard({ panels }: { panels: Panel[] }) {
  const { order } = useJob();
  const settings = order.settingsSnapshot;
  const { sizes, withUnit } = useUnits();
  const blanks = panels
    .filter((panel) => !panelProblem(panel, settings))
    .flatMap((panel) => blanksOf(panel, settings))
    .filter((blank) => blank.face);

  return settings.laminates.map((laminate) => {
    const own = blanks.filter((b) => b.materialId === laminate.id);
    if (own.length === 0) return null;
    const count = own.reduce((n, b) => n + b.panel.quantity, 0);
    const allowance = settings.rules.laminateAllowance;
    return (
      <Card
        key={laminate.id} title={[laminate.name, laminate.colour].filter(Boolean).join(', ')}
        description={`${count} pieces of sunmica${allowance > 0 ? `, each up to ${withUnit(allowance)} larger than its board to trim after gluing` : ''}.`}
      >
        <DataTable caption={`Sunmica: ${laminate.name} ${laminate.colour}`} columns={COLUMNS} lined>
          {own.map(({ panel, face, length, width }) => (
            <tr key={`${panel.id} ${face}`}>
              <td>
                <span className="material-group__name">{panel.name}</span>
                <div className="data-table__sub">{order.products.find((p) => p.id === (panel.productId ?? panel.belongsTo?.productId))?.name ?? 'Added by hand'}</div>
              </td>
              <td>{face === 'outer' ? 'Outer' : 'Inner'}</td>
              <td className="data-table__cell--numeric">{panel.quantity}</td>
              <td className="data-table__cell--numeric material-group__cut-size">{sizes(length, width)}</td>
            </tr>
          ))}
        </DataTable>
      </Card>
    );
  });
}
