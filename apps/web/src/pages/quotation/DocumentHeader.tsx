import type { Company } from '@squarefoot/core';
import { Logo } from '../../components/Logo';
import { stateName } from '../../states';

/** The logo, and across from it what the paper is and who it is from. */
export function DocumentHeader({ title, company }: { title: string; company: Company }) {
  const contact = [company.phone, company.email].filter(Boolean).join(', ');
  return (
    <header className="bill__header">
      <Logo kind="full" />
      <div className="bill__company">
        <h2 className="bill__title">{title}</h2>
        <p className="bill__company-name">{company.name}</p>
        <p className="bill__address">{company.address}</p>
        {company.gstin && <p>GSTIN: {company.gstin}</p>}
        <p>State: {stateName(company.stateCode)}</p>
        {contact && <p>{contact}</p>}
      </div>
    </header>
  );
}
