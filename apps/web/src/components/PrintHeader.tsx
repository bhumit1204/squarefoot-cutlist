import { useSettings } from '../state/SettingsContext';
import { Logo } from './Logo';
import './PrintHeader.css';

/** Company header. Shown only on paper, at the top of every printout. */
export function PrintHeader() {
  const { address, gstin } = useSettings().settings.company;
  return (
    <div className="print-header">
      <Logo kind="name" />
      <div className="print-header__details">
        <p className="print-header__address">{address}</p>
        {gstin && <p>GSTIN: {gstin}</p>}
      </div>
    </div>
  );
}
