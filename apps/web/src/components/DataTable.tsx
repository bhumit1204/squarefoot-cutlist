import type { ReactNode } from 'react';
import './DataTable.css';

export interface Column {
  label: string;
  size?: 'narrow' | 'wide';
  /** Right-aligned, to match the numbers below. */
  numeric?: boolean;
  /** Read out but not shown, for a column of buttons. */
  hideLabel?: boolean;
}

/** Table frame. Pass the rows as children. Scrolls sideways if the screen is too narrow. */
export function DataTable({ caption, columns, lined, children }: {
  caption: string;
  columns: Column[];
  /** Lines between the rows, for tables of text. */
  lined?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`data-table${lined ? ' data-table--lined' : ''}`}>
      <table className="data-table__table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map(({ label, size, numeric, hideLabel }) => (
              <th
                key={label}
                scope="col"
                className={[
                  'data-table__heading',
                  size && `data-table__heading--${size}`,
                  numeric && 'data-table__heading--numeric',
                ].filter(Boolean).join(' ')}
              >
                {hideLabel ? <span className="visually-hidden">{label}</span> : label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
