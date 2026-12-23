import { formatDecimal, type CostBreakdown, type Order, type PricingMode } from '@squarefoot/core';
import { SampleBadge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { Notice } from '../../components/Notice';
import { amount } from '../../format';
import './CostCard.css';

const COLUMNS: Column[] = [
  { label: 'Item', size: 'wide' },
  { label: 'Quantity', numeric: true },
  { label: 'Amount (₹)', numeric: true },
];
const metres = (mm: number) => `${(mm / 1000).toFixed(2)} m`;

/** What the job costs to make. Never printed, as it shows the margin. */
export function CostCard({ cost, order, pricing }: { cost: CostBreakdown; order: Order; pricing: PricingMode }) {
  const { materials, laminates, edgeBands, hardware, margin } = order.settingsSnapshot;
  const nameOf = (list: { id: string; name: string; colour?: string }[], id: string) => {
    const item = list.find((x) => x.id === id);
    return item ? [item.name, item.colour].filter(Boolean).join(', ') : '?';
  };

  const sheetsOf = (list: { id: string; name: string; colour: string }[]) =>
    cost.sheets.filter((s) => list.some((x) => x.id === s.materialId)).map((s) => ({
      name: nameOf(list, s.materialId), quantity: `${s.sheets} ${s.sheets === 1 ? 'sheet' : 'sheets'}`, amount: s.amount,
    }));

  const groups = [
    { title: 'Sheets', lines: sheetsOf(materials) },
    { title: 'Sunmica', lines: sheetsOf(laminates) },
    {
      title: 'Edge band',
      lines: cost.edgeBands.map((b) => ({ name: nameOf(edgeBands, b.edgeBandId), quantity: metres(b.length), amount: b.amount })),
    },
    {
      title: 'Hardware',
      lines: cost.hardware.map((h) => ({
        name: nameOf(hardware, h.hardwareId), quantity: h.length === undefined ? String(h.quantity) : metres(h.length), amount: h.amount,
      })),
    },
    { title: 'Labour', lines: [{ name: 'Making and fitting', quantity: '', amount: cost.labour }] },
  ].filter((group) => group.lines.length > 0);
  const free = groups.flatMap((g) => g.lines).filter((line) => line.amount === 0);

  return (
    <div className="stack no-print">
      {free.length > 0 && (
        <Notice tone="warning">
          Priced at ₹0: {free.map((line) => line.name).join(', ')}. Check the prices in Setup, then update this job.
        </Notice>
      )}
      <Card title="Cost breakdown" description="Whole sheets are charged. This part is not printed." aside={<SampleBadge />}>
        <DataTable caption="Cost breakdown" columns={COLUMNS} lined>
          {groups.map((group) => [
            <tr key={group.title}>
              <th className="cost-card__group" scope="colgroup" colSpan={2}>{group.title}</th>
              <td className="cost-card__group data-table__cell--numeric">
                {amount(group.lines.reduce((sum, line) => sum + line.amount, 0))}
              </td>
            </tr>,
            ...group.lines.map((line) => (
              <tr key={`${group.title} ${line.name}`} className="cost-card__line">
                <td>{line.name}</td>
                <td className="data-table__cell--numeric">{line.quantity}</td>
                <td className="data-table__cell--numeric">{amount(line.amount)}</td>
              </tr>
            )),
          ])}
          <tr className="cost-card__total">
            <td colSpan={2}>Cost</td>
            <td className="data-table__cell--numeric">{amount(cost.cost)}</td>
          </tr>
          <tr>
            <td colSpan={2}>Margin, {formatDecimal(margin, 2)}% on cost</td>
            <td className="data-table__cell--numeric">{amount(cost.margin)}</td>
          </tr>
          <tr className="cost-card__total">
            <td colSpan={2}>Cost + margin, before GST{pricing === 'sqft' && ' (not used with per sq.ft. pricing)'}</td>
            <td className="data-table__cell--numeric">{amount(cost.price)}</td>
          </tr>
        </DataTable>
      </Card>
    </div>
  );
}
