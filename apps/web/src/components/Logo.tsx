import './Logo.css';

/**
 * Text logo, used in the sidebar and on printouts.
 * To use an image, replace the contents of the span with
 * <img className="logo__image" src="/logo.svg" alt="SquareFoot Innovations" />
 * and put logo.svg in apps/web/public.
 */
export function Logo() {
  return (
    <span className="logo">
      <span className="logo__name">SquareFoot</span> <span className="logo__suffix">Innovations</span>
    </span>
  );
}
