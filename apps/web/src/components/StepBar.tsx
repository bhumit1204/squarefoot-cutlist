import { pageLink, STEPS, useCanOpen, useTitleOf, type PageId } from '../routes';
import { LinkButton } from './Button';
import './StepBar.css';

/** Where you are in the job, and the way to the next step. */
export function StepBar({ current }: { current: PageId }) {
  const canOpen = useCanOpen();
  const steps = STEPS.filter((step) => canOpen(step.id));
  const titleOf = useTitleOf();
  const at = steps.findIndex((step) => step.id === current);
  if (steps.length < 2) return null;
  return (
    <div className="step-bar no-print">
      <nav aria-label="Job steps">
        <ol className="step-bar__list">
          {steps.map(({ id, label }, i) => (
            <li key={id} className="step-bar__item">
              <a
                className={`step-bar__link${i < at ? ' step-bar__link--past' : ''}${i === at ? ' step-bar__link--current' : ''}`}
                href={pageLink(id)} aria-current={i === at ? 'step' : undefined}
              >
                <span className="step-bar__number">{i + 1}</span> {id === 'quotation' ? titleOf(id) : label}
              </a>
            </li>
          ))}
        </ol>
      </nav>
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
