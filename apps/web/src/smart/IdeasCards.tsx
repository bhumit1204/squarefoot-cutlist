import { changeFitsRoom, type Change, type Idea, type Site } from '@squarefoot/core';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Notice } from '../components/Notice';
import { useJob } from '../state/JobContext';
import { useSettings } from '../state/SettingsContext';
import { about, describeChange, sheetCount } from './describe';
import './IdeasCards.css';
import { useIdeas } from './useIdeas';

/** Only for a job without problems. */
export function IdeasCards({ site, onApply }: { site: Site; onApply: (change: Change) => void }) {
  const { order, remembered } = useJob();
  const state = useIdeas(order, useSettings().settings.sizePresets, remembered);

  switch (state.status) {
    case 'failed': return <Notice tone="error">The check failed: {state.error}</Notice>;
    case 'noLayout': return <Notice tone="warning">Some panels don’t fit on a sheet. Make them smaller first. The Job screen shows which.</Notice>;
    case 'working':
      return (
        <Card title="Looking for ideas…">
          <progress className="ideas__progress" aria-label="Checked so far" max={state.total || 1} value={state.done} />
          <p className="ideas__note">Working out real sheet layouts. A large job can take half a minute.</p>
        </Card>
      );
  }

  const { save } = state.ideas;
  const fits = (idea: Idea) => changeFitsRoom(idea.change, order, site);
  const grow = state.ideas.grow.filter(fits);
  const add = state.ideas.add.filter(fits);
  const list = <T extends Idea>(ideas: T[], effect: (idea: T) => string) => (
    <ul className="ideas">
      {ideas.map((idea, i) => {
        const text = describeChange(idea.change, order);
        return (
          <li key={i} className="ideas__item">
            <div>
              <p className="ideas__text">{text}</p>
              <p className="ideas__note">{effect(idea)}</p>
            </div>
            <Button aria-label={`Apply: ${text}`} onClick={() => onApply(idea.change)}>Apply</Button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <Card title="Save a sheet" description="Small changes, up to 100 mm (30 mm in depth), that need fewer sheets. Try one at a time, as each changes the others.">
        {save.length > 0
          ? list(save, ({ sheets, cost }) => `${sheetCount(-sheets)} less. Your cost goes down ${about(cost)}.`)
          : <p className="ideas__note">Nothing found. No size here can shrink that little on its own and save a sheet.</p>}
      </Card>
      {add.length > 0 && (
        <Card title="Offer one more product" description="Made with this job, it can use board that would be left over. The difference is room for a discount.">
          {list(add, ({ sheets, cost, alone }) =>
            `Costs you ${about(cost)} with this job (${sheets > 0 ? `${sheetCount(sheets)} more` : 'no more sheets'}), or ${about(alone.cost)} on its own.`)}
        </Card>
      )}
      {grow.length > 0 && (
        <Card title="Larger for the same sheets" description="More storage for the customer at little extra cost.">
          {list(grow, ({ cost }) => `No more sheets. Your cost goes ${cost < 0 ? 'down' : 'up'} ${about(cost)}.`)}
        </Card>
      )}
    </>
  );
}
