import { nextStep, pageLink, STEPS, type PageId } from '../routes';
import { LinkButton } from './Button';
import './StepBar.css';

/** Where you are in the job, and the way to the next step. */
export function StepBar({ current }: { current: PageId }) {
  const at = STEPS.findIndex((step) => step.id === current);
  return (
    <div className="step-bar no-print">
      <nav aria-label="Job steps">
        <ol className="step-bar__list">
          {STEPS.map(({ id, label }, i) => (
            <li key={id} className="step-bar__item">
              <a
                className={`step-bar__link${i < at ? ' step-bar__link--past' : ''}${i === at ? ' step-bar__link--current' : ''}`}
                href={pageLink(id)} aria-current={i === at ? 'step' : undefined}
              >
                <span className="step-bar__number">{i + 1}</span> {label}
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
  const next = nextStep(current);
  return next && <LinkButton variant={variant} href={pageLink(next.id)}>Next: {next.label}</LinkButton>;
}
