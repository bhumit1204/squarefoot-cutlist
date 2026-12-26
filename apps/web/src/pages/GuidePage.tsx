import { setupSteps, type SetupStep, type SetupStepId } from '@squarefoot/core';
import type { ComponentType } from 'react';
import { Badge } from '../components/Badge';
import { LinkButton } from '../components/Button';
import { Card } from '../components/Card';
import { PageHeader } from '../components/PageHeader';
import { StepList } from '../components/StepBar';
import { pageLink, usePagePart } from '../routes';
import { useSettings } from '../state/SettingsContext';
import { BankCard, BillsCard, CompanyCard } from './company/DetailsCards';
import './GuidePage.css';
import { EdgeBandsCard } from './settings/EdgeBandsCard';
import { HardwareCard } from './settings/HardwareCard';
import { LaminatesCard } from './settings/LaminatesCard';
import { MaterialsCard } from './settings/MaterialsCard';
import { PricingCard } from './settings/PricingCard';
import { UnitsCard } from './settings/UnitsCard';

interface Step {
  id: SetupStepId;
  label: string;
  title: string;
  help: string;
  /** The same cards as in Setup and My company. */
  cards: ComponentType[];
  /** Whether the prices of this step can come from an Excel file. */
  canImport?: boolean;
}
const STEPS: Step[] = [
  { id: 'company', label: 'Company', title: 'Your company', help: 'Printed on every quotation and bill. Have your GST certificate ready.', cards: [CompanyCard] },
  { id: 'bills', label: 'Bills', title: 'Bills and payment', help: 'How bills are numbered, and where customers pay. If you made bills this year already, set the next number. Ask your accountant for the HSN code.', cards: [BillsCard, BankCard] },
  { id: 'prices', label: 'Boards', title: 'Boards, sunmica and edge band', help: 'Enter what you pay for each. Delete what you don’t use, and add what is missing. Sunmica can stay empty.', cards: [MaterialsCard, LaminatesCard, EdgeBandsCard], canImport: true },
  { id: 'hardware', label: 'Hardware', title: 'Hardware', help: 'Enter what you pay for each. The products need at least one hinge, handle, channel, hanging rod and sliding door fitting, so these can’t all be deleted.', cards: [HardwareCard], canImport: true },
  { id: 'labour', label: 'Labour', title: 'Labour, margin and GST', help: 'These are added to the cost of a job. Confirm the GST rate with your accountant.', cards: [PricingCard, UnitsCard] },
];
const LAST = 'done';

/** For the owner of a new business: everything that is needed to start, one step at a time. Saved as it is typed. */
export function GuidePage() {
  const part = usePagePart();
  const { settings } = useSettings();
  const state = new Map(setupSteps(settings).map((step) => [step.id, step]));
  const isDone = (id: SetupStepId) => state.get(id)!.missing.length === 0 && state.get(id)!.advice.length === 0;

  const at = part === LAST ? STEPS.length : Math.max(0, STEPS.findIndex((step) => step.id === part));
  const step = STEPS[at];
  const link = (index: number) => pageLink('guide', STEPS[index]?.id ?? LAST);
  return (
    <>
      <PageHeader
        title={step ? step.title : 'Ready to start?'}
        description={step ? step.help : 'What you entered is saved. You can change it later under My company and Setup.'}
        actions={step?.canImport && <LinkButton variant="secondary" href={pageLink('import', 'guide')}>Import from Excel</LinkButton>}
      />
      <StepList
        label="Setup steps" at={at}
        steps={[
          ...STEPS.map(({ id, label }, i) => ({ id, label, href: link(i), isPast: isDone(id) })),
          { id: LAST, label: 'Finish', href: link(STEPS.length), isPast: false },
        ]}
      />
      {step ? step.cards.map((StepCard, i) => <StepCard key={`${step.id} ${i}`} />) : <Finish state={state} linkTo={(id) => pageLink('guide', id)} />}
      <div className="guide__move">
        {at > 0 ? <LinkButton variant="secondary" href={link(at - 1)}>Back</LinkButton> : <span />}
        {step && <LinkButton href={link(at + 1)}>Next: {STEPS[at + 1]?.label ?? 'Finish'}</LinkButton>}
      </div>
    </>
  );
}

function Finish({ state, linkTo }: { state: Map<SetupStepId, SetupStep>; linkTo: (id: SetupStepId) => string }) {
  const isReady = [...state.values()].every(({ missing }) => missing.length === 0);
  return (
    <>
      <Card title={isReady ? 'Everything needed is there' : 'Still missing'}>
        <ul className="guide__list">
          {STEPS.map(({ id, title }) => {
            const { missing, advice } = state.get(id)!;
            return (
              <li key={id} className="guide__item">
                <div>
                  <strong>{title}</strong>
                  {[...missing, ...advice].map((text) => <p key={text} className="guide__detail">{text}.</p>)}
                </div>
                {missing.length > 0 ? <LinkButton variant="secondary" href={linkTo(id)} aria-label={`Complete: ${title}`}>Complete</LinkButton>
                  : advice.length > 0 ? <LinkButton variant="secondary" href={linkTo(id)} aria-label={`Check: ${title}`}>Check</LinkButton>
                    : <Badge tone="success">Done</Badge>}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card title="What next" description={isReady ? undefined : 'You can look around already. Quotations and bills wait until nothing is missing.'}>
        <div className="row">
          <LinkButton variant={isReady ? 'primary' : 'secondary'} href={pageLink('job')}>Make the first job</LinkButton>
          <LinkButton variant="secondary" href={pageLink('company', 'users')}>Add your staff</LinkButton>
          <LinkButton variant="secondary" href={pageLink('stock')}>Enter your stock</LinkButton>
          <LinkButton variant="secondary" href={pageLink('import', 'guide')}>Import customers and products</LinkButton>
        </div>
      </Card>
    </>
  );
}
