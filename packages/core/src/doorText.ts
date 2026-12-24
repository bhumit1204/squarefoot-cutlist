import { allSections } from './custom/tree';
import type { Product } from './types';

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** What is at the front, for the quotation: '3 doors', '2 sliding doors, 4 drawers'. '' for an open unit. */
export function doorText(product: Product): string {
  switch (product.type) {
    case 'wardrobe': return count(product.options.doors ?? 2, 'door');
    case 'kitchenBase': return count(product.options.doors, 'door');
    case 'tvUnit': return '2 doors';
    case 'custom': {
      const sections = allSections(product.options.root);
      const doors = (kind: 'hinged' | 'sliding') =>
        sections.reduce((n, s) => n + (s.front?.kind === kind ? s.front.doors : 0), 0);
      const drawers = sections.reduce((n, s) => n + (s.split ? 0 : (s.drawers ?? 0)), 0);
      return [
        doors('hinged') && count(doors('hinged'), 'door'),
        doors('sliding') && count(doors('sliding'), 'sliding door'),
        drawers && count(drawers, 'drawer'),
      ].filter(Boolean).join(', ');
    }
  }
}
