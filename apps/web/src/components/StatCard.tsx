import { Icon, type IconName, type Tone } from './Icon';
import './StatCard.css';

interface Props {
  label: string;
  value: string;
  /** A short line under the value. */
  note?: string;
  icon: IconName;
  tone: Tone;
}

/** One summary figure, such as sheets used or total cost. */
export function StatCard({ label, value, note, icon, tone }: Props) {
  return (
    <div className="stat-card">
      <Icon name={icon} tone={tone} />
      <div>
        <p className="stat-card__label">{label}</p>
        <p className="stat-card__value">{value}</p>
        {note && <p className="stat-card__note">{note}</p>}
      </div>
    </div>
  );
}
