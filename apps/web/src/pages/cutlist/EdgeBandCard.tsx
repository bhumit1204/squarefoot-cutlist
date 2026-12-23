import { edgeBandLengths, formatDecimal, type Panel } from '@squarefoot/core';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { useJob } from '../../state/JobContext';

const COLUMNS: Column[] = [
  { label: 'Edge band', size: 'wide' },
  { label: 'Colour or finish' },
  { label: 'Thickness (mm)', numeric: true },
  { label: 'Total length (m)', numeric: true },
];

export function EdgeBandCard({ panels }: { panels: Panel[] }) {
  const { edgeBands } = useJob().order.settingsSnapshot;
  const totals = edgeBandLengths(panels);
  if (totals.length === 0) return null;

  return (
    <Card title="Edge band total" description="Measured on the finished sizes, with nothing added for trimming.">
      <DataTable caption="Edge band total" columns={COLUMNS} lined>
        {totals.map(({ edgeBandId, length }) => {
          const band = edgeBands.find((b) => b.id === edgeBandId);
          return (
            <tr key={edgeBandId}>
              <td>{band?.name ?? 'No longer in Setup'}</td>
              <td>{band?.colour || '–'}</td>
              <td className="data-table__cell--numeric">{band ? formatDecimal(band.thickness, 3) : '?'}</td>
              <td className="data-table__cell--numeric">{(length / 1000).toFixed(2)}</td>
            </tr>
          );
        })}
      </DataTable>
    </Card>
  );
}
