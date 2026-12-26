import { pageLink, STEPS, useCanOpen, useTitleOf, type PageId } from '../routes';
import { LinkButton } from './Button';
import './StepBar.css';

/** Numbered steps, one after the other. */
export function StepList({ label: name, steps, at }: {
  label: string;
  steps: { id: string; label: string; href: string; isPast: boolean }[];
  at: number;
}) {
  return (
    <nav aria-label={name}>
      <ol className="step-bar__list">
        {steps.map(({ id, label, href, isPast }, i) => (
          <li key={id} className="step-bar__item">
            <a
              className={`step-bar__link${isPast ? ' step-bar__link--past' : ''}${i === at ? ' step-bar__link--current' : ''}`}
              href={href} aria-current={i === at ? 'step' : undefined}
            >
              <span className="step-bar__number">{i + 1}</span> {label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Where you are in the job, and the way to the next step. */
export function StepBar({ current }: { current: PageId }) {
  const canOpen = useCanOpen();
  const steps = STEPS.filter((step) => canOpen(step.id));
  const titleOf = useTitleOf();
  const at = steps.findIndex((step) => step.id === current);
  if (steps.length < 2) return null;
  return (
    <div className="step-bar no-print">
      <StepList
        label="Job steps" at={at}
        steps={steps.map(({ id, label }, i) => ({ id, label: id === 'quotation' ? titleOf(id) : label, href: pageLink(id), isPast: i < at }))}
      />
      <NextLink current={current} />
    </div>
  );
}

/** Nothing on the last step. */
export function NextLink({ current, variant }: { current: PageId; variant?: 'primary' | 'secondary' }) {
  const canOpen = useCanOpen();
  const titleOf = useTitleOf();
  const next = STEPS.slice(STEPS.findIndex((step) => step.id === current) + 1).find((step) => canOpen(step.id));
  return next && <LinkButton variant={variant} href={pageLink(next.id)}>Next: {next.id === 'quotation' ? titleOf(next.id) : next.label}</LinkButton>;
}
