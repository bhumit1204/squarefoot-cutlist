import { companyProblems, unpricedItems } from '@squarefoot/core';
import { pageLink } from '../routes';
import { useSession } from '../state/SessionContext';
import { useSettings } from '../state/SettingsContext';
import { LinkButton } from './Button';
import { Notice } from './Notice';
import './ProblemsNotice.css';

/** For the owner of a new business: what must be entered before quotations and bills can be made. */
export function SetupNotice({ inSetup }: { inSetup?: boolean }) {
  const { isOwner } = useSession();
  const { settings } = useSettings();
  const unpriced = unpricedItems(settings);
  const company = companyProblems(settings.company);
  if (!isOwner || (unpriced.length === 0 && company.length === 0)) return null;

  return (
    <Notice
      tone="warning"
      action={unpriced.length > 0 && !inSetup ? <LinkButton href={pageLink('settings')}>Open Setup</LinkButton>
        : company.length > 0 && <LinkButton href={pageLink('company')}>Open My company</LinkButton>}
    >
      <p>Before you start:</p>
      <ul className="problems-notice__list">
        {unpriced.length > 0 && <li>Setup: enter a price for {unpriced.map((item) => item.name).join('; ')}. Delete what you don’t use.</li>}
        {unpriced.length > 0 && settings.labour.rate === 0 && <li>Setup: enter your labour rate.</li>}
        {unpriced.length > 0 && settings.margin === 0 && <li>Setup: enter your margin, or jobs are quoted at cost.</li>}
        {company.length > 0 && <li>My company, needed for bills: {company.join('. ')}.</li>}
      </ul>
    </Notice>
  );
}
