import type { Order, UnplacedPanel } from '@squarefoot/core';
import { Notice } from './Notice';
import './ProblemsNotice.css';

/** Lists the panels that fit on no sheet, as they are missing from the layout and the cost. */
export function UnplacedNotice({ unplaced, order }: { unplaced: UnplacedPanel[]; order: Order }) {
  if (unplaced.length === 0) return null;
  return (
    <Notice tone="error">
      <p>These panels don’t fit on a sheet, so they are missing from the layout and can’t be priced:</p>
      <ul className="problems-notice__list">
        {unplaced.map(({ panelId, quantity, reason }) => {
          const panel = order.panels.find((p) => p.id === panelId)!;
          const product = order.products.find((p) => p.id === panel.productId);
          return (
            <li key={panelId}>
              {[product?.name, panel.name].filter(Boolean).join(', ')} (quantity {quantity}). {reason}.
            </li>
          );
        })}
      </ul>
    </Notice>
  );
}
