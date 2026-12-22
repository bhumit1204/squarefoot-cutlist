import type { ComponentProps } from 'react';
import './Chip.css';

/** One of a few quick choices in a row. Leave `selected` out for a chip that does something instead. */
export function Chip({ selected, ...rest }: Omit<ComponentProps<'button'>, 'className'> & { selected?: boolean }) {
  return <button type="button" className={`chip${selected ? ' chip--selected' : ''}`} aria-pressed={selected} {...rest} />;
}
