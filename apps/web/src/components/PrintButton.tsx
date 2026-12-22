import { Button } from './Button';

/** Opens the browser's print window, which can also save a PDF. */
export function PrintButton() {
  return <Button onClick={() => window.print()}>Print or save PDF</Button>;
}
