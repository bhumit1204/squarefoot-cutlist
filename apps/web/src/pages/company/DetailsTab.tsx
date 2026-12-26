import { companyProblems } from '@squarefoot/core';
import { Notice } from '../../components/Notice';
import { useSettings } from '../../state/SettingsContext';
import '../../components/ProblemsNotice.css';
import { BillFilesCard } from './BillFilesCard';
import { CareCards } from './CareCards';
import { BankCard, BillsCard, CompanyCard } from './DetailsCards';

export function DetailsTab() {
  const missing = companyProblems(useSettings().settings.company);
  return (
    <>
      {missing.length > 0 && (
        <Notice tone="warning">
          <p>Bills can be made once this is filled in:</p>
          <ul className="problems-notice__list">{missing.map((problem) => <li key={problem}>{problem}</li>)}</ul>
        </Notice>
      )}
      <CompanyCard />
      <BankCard />
      <BillsCard />
      <BillFilesCard />
      <CareCards />
    </>
  );
}
