import { RIGHTS, type Right, type User } from '@squarefoot/core';

/** What the owner reads when ticking them. */
export const RIGHT_TEXTS: Record<Right, { label: string; hint: string }> = {
  jobs: { label: 'Jobs', hint: 'Make and change jobs and customers' },
  cutting: { label: 'Cut list and sheets', hint: 'See, change and print them. No prices' },
  quotations: { label: 'Quotations', hint: 'Make, open and print them' },
  bills: { label: 'Bills', hint: 'Make, open and print them' },
  cancelBills: { label: 'Cancel bills', hint: 'With a reason, which stays in the list' },
  products: { label: 'Products and stickers', hint: 'See the products list, and print stickers' },
};

export const rightsText = ({ role, rights }: User) =>
  (role === 'owner' || rights.length === RIGHTS.length ? 'Everything' : rights.map((right) => RIGHT_TEXTS[right].label).join(', '))
  + (role === 'staff' && rights.length === RIGHTS.length ? ' but costs, Setup and My company' : '');
