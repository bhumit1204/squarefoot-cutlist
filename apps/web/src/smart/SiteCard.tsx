import { checkSite, type Site, type SiteProblem } from '@squarefoot/core';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Notice } from '../components/Notice';
import { NumberField } from '../components/NumberField';
import { useJob } from '../state/JobContext';
import './SiteCard.css';

/** The least height offered as a fix. Below this, the cabinet needs another plan. */
const LEAST_HEIGHT = 300;

/** Will it go in? The questions that otherwise come up on the day of fitting. */
export function SiteCard({ site, onChange: save, onSetHeight }: {
  site: Site;
  onChange: (site: Site) => void;
  onSetHeight: (productId: string, height: number) => void;
}) {
  const { order } = useJob();
  const { ceiling, lift } = site;
  const setLift = (changes: Partial<typeof lift>) => save({ ...site, lift: { ...lift, ...changes } });

  const sides = [lift.width, lift.depth, lift.height];
  const hasLift = sides.every((mm) => mm > 0);
  const partLift = !hasLift && sides.some((mm) => mm > 0);
  const problems = checkSite(order, site);
  const heights = problems.filter((p) => p.kind !== 'notInLift');
  const parts = problems.filter((p) => p.kind === 'notInLift');
  const nameOf = (id: string | null) => order.products.find((p) => p.id === id)?.name ?? 'Added by hand';

  return (
    <Card title="Will it go in?" description="Measure the customer’s home, in mm. Leave 0 for anything you don’t know.">
      <div className="form-grid">
        <NumberField label="Floor to ceiling (mm)" hint="Lowest point, such as a false ceiling" min={0} max={6000} value={ceiling} onChange={(mm) => save({ ...site, ceiling: mm })} />
        <NumberField label="Lift width inside (mm)" min={0} max={5000} value={lift.width} onChange={(width) => setLift({ width })} />
        <NumberField label="Lift depth inside (mm)" min={0} max={5000} value={lift.depth} onChange={(depth) => setLift({ depth })} />
        <NumberField label="Lift height inside (mm)" min={0} max={5000} value={lift.height} onChange={(height) => setLift({ height })} />
      </div>
      <div className="site-card__results">
        {heights.map((problem) => (
          <Notice
            key={problem.productId} tone={problem.kind === 'tooTall' ? 'error' : 'warning'}
            action={problem.most >= LEAST_HEIGHT && (
              <Button onClick={() => onSetHeight(problem.productId, problem.most)}>Make it {problem.most} high</Button>
            )}
          >
            {heightText(problem, nameOf(problem.productId))}
          </Notice>
        ))}
        {parts.length > 0 && (
          <Notice tone="warning">
            <p>Plan for the stairs. These parts don’t fit in the lift, even at an angle:</p>
            <ul className="site-card__parts">
              {parts.map(({ panelId, productId }) => {
                const panel = order.panels.find((p) => p.id === panelId)!;
                return <li key={panelId}>{nameOf(productId)}, {panel.name}: {panel.length} × {panel.width} mm (quantity {panel.quantity})</li>;
              })}
            </ul>
          </Notice>
        )}
        {ceiling > 0 && heights.length === 0 && <p className="site-card__good">✓ Every product can be put together on the floor and tilted up.</p>}
        {hasLift && parts.length === 0 && <p className="site-card__good">✓ Every part fits in the lift. Check the lift door too.</p>}
        {partLift && <p className="site-card__note">Fill in all three lift sizes to check the parts.</p>}
      </div>
    </Card>
  );
}

function heightText(problem: Extract<SiteProblem, { kind: 'tooTall' | 'cannotTilt' }>, name: string): string {
  return problem.kind === 'tooTall'
    ? `${name} is higher than the room.`
    : `${name} can’t be tilted up after it is put together on the floor. That needs ${problem.needs} mm. Put it together standing up, or make it lower.`;
}
