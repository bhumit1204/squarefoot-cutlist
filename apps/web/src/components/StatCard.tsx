import './StatCard.css';

interface Props {
  label: string;
  value: string;
  /** A short line under the value. */
  note?: string;
}

/** One summary figure, such as sheets used or total cost. */
export function StatCard({ label, value, note }: Props) {
  return (
    <div className="stat-card">
      <p className="stat-card__label">{label}</p>
      <p className="stat-card__value">{value}</p>
      {note && <p className="stat-card__note">{note}</p>}
    </div>
  );
}
