import { billProblems, identityProblems } from './documents';
import { unpricedItems } from './costing/unpriced';
import type { Settings } from './types';

export type SetupStepId = 'company' | 'bills' | 'prices' | 'hardware' | 'labour';

export interface SetupStep {
  id: SetupStepId;
  /** What has to be entered before quotations and bills can be made. */
  missing: string[];
  /** What is most likely forgotten, though it can be meant that way. */
  advice: string[];
}

/** How far a new business is with its setup, in the order of the guide. */
export function setupSteps(settings: Settings): SetupStep[] {
  const { hardware, labour, margin, company } = settings;
  const unpriced = unpricedItems(settings);
  const isHardware = ({ id }: { id: string }) => hardware.some((h) => h.id === id);
  const price = ({ name }: { name: string }) => `Enter a price for ${name}`;
  return [
    { id: 'company', missing: identityProblems(company), advice: [] },
    { id: 'bills', missing: billProblems(company), advice: [] },
    { id: 'prices', missing: unpriced.filter((item) => !isHardware(item)).map(price), advice: [] },
    { id: 'hardware', missing: unpriced.filter(isHardware).map(price), advice: [] },
    {
      id: 'labour', missing: [],
      advice: [
        ...(labour.rate === 0 ? ['The labour rate is 0, so jobs are quoted without labour'] : []),
        ...(margin === 0 ? ['The margin is 0, so jobs are quoted at cost'] : []),
      ],
    },
  ];
}
