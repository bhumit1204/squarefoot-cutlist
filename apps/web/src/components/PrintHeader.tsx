import { sampleSettings } from '@squarefoot/core';
import { Logo } from './Logo';
import './PrintHeader.css';

/** Company header. Shown only on paper, at the top of every printout. */
export function PrintHeader() {
  return (
    <div className="print-header">
      <Logo />
      <p className="print-header__address">{sampleSettings.company.address}</p>
    </div>
  );
}
