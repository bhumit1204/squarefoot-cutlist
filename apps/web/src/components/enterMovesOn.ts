import type { KeyboardEvent } from 'react';

const FIELDS = 'input:not([type="checkbox"], [type="radio"]), select, textarea';

/**
 * Enter goes to the next field, as on a spreadsheet. Add data-enter-stop to a button that
 * should be next after the last field. In a dialog, that is always its last button.
 */
export function enterMovesOn(event: KeyboardEvent): void {
  const from = event.target as HTMLElement;
  if (event.key !== 'Enter' || event.defaultPrevented || event.nativeEvent.isComposing) return;
  // In a text box with several lines, Enter starts a new line.
  if (!from.matches(FIELDS) || from.matches('textarea')) return;
  event.preventDefault();

  const dialog = from.closest('dialog');
  const last = dialog ? ', .dialog__actions > :last-child' : ', [data-enter-stop]';
  const stops = [...(dialog ?? event.currentTarget).querySelectorAll<HTMLElement>(FIELDS + last)]
    .filter((el) => !el.matches(':disabled') && el.checkVisibility());
  stops[stops.indexOf(from) + 1]?.focus();
}
