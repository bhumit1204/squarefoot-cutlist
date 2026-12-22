import { checkBuild, type BuildProblem } from '@squarefoot/core';
import { Card } from '../components/Card';
import { useJob } from '../state/JobContext';

const TEXT: Record<BuildProblem['kind'], (size: number, most: number) => string> = {
  wideDoor: (size, most) => `Its doors are ${size} mm wide. Over ${most} mm, a hinged door this high tends to drop. Choose more doors on the Job screen, or make it narrower.`,
  longShelf: (size, most) => `Its longest shelf is ${size} mm. Over ${most} mm, a shelf tends to bend. Make it narrower, or add a support.`,
};

/** Only appears if there is something to say. */
export function BuildCard() {
  const { order } = useJob();
  const found = order.products.flatMap((product) =>
    checkBuild(product, order.settingsSnapshot).map((problem) => ({ ...problem, name: product.name })));
  if (found.length === 0) return null;

  return (
    <Card title="Will it last?" description="Workshop rules of thumb. You can go ahead if you know it holds.">
      <ul className="ideas">
        {found.map(({ kind, productId, name, size, most }) => (
          <li key={`${productId} ${kind}`} className="ideas__item">
            <div>
              <p className="ideas__text">{name}</p>
              <p className="ideas__note">{TEXT[kind](size, most)}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
