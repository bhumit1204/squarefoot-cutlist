import { sheetType, type OptimizeResult, type Order } from '@squarefoot/core';
import { useMemo } from 'react';
import { Lazy3D } from '../../components/view3d/Lazy3D';
import { sheetKey, whereUsed, type SheetFocus } from './usedIn';
import './UsedInPanel.css';

/** Shows in 3D where a piece, or everything on a sheet, goes. Stays in view next to the sheets. */
export function UsedInPanel({ result, order, focus }: { result: OptimizeResult; order: Order; focus: SheetFocus | null }) {
  const used = useMemo(() => whereUsed(result, order), [result, order]);
  const pieces = useMemo(() => {
    const onSheet = (focus && used.get(sheetKey(focus))) ?? [];
    return focus?.placement == null ? onSheet : onSheet.slice(focus.placement, focus.placement + 1);
  }, [used, focus]);
  const highlighted = useMemo(() => new Set(pieces.flatMap((p) => p.blockIds)), [pieces]);
  const products = useMemo(
    () => order.products.filter((product) => pieces.some((p) => p.productId === product.id)),
    [order.products, pieces],
  );
  if (!focus) return null;

  const piece = focus.placement === null ? undefined : pieces[0];
  const material = sheetType(focus.materialId, order.settingsSnapshot);
  const isOffcut = result.sheets.some((s) => s.stockOffcut && s.materialId === focus.materialId && s.sheetNumber === focus.sheetNumber);
  const title = piece
    ? `${piece.name}${piece.face ? `, ${piece.face} side` : ''}`
    : `${isOffcut ? 'Offcut' : `Sheet ${focus.sheetNumber}`}, ${[material?.name, material?.colour].filter(Boolean).join(', ')}`;
  const place = piece
    ? [
        products[0]?.name ?? 'Not for a product',
        piece.units > 1 && !piece.isManual && `unit ${piece.unit} of ${piece.units}`,
        piece.isManual && products[0] && (piece.blockIds.length > 0 ? 'added by hand, goes with the marked part' : 'added by hand'),
      ].filter(Boolean).join(', ')
    : `Used in ${products.map((p) => p.name).join(', ') || 'panels added by hand'}`;

  return (
    <aside className="used-in no-print" aria-label="Where it is used">
      <div className="used-in__text" aria-live="polite">
        <h3>{title}</h3>
        <p className="used-in__place">{place}</p>
      </div>
      <div className="used-in__view">
        {products.length > 0
          ? <Lazy3D products={products} settings={order.settingsSnapshot} highlighted={highlighted} label={`${title}. ${place}`} />
          : <p className="used-in__none">This panel was added by hand, without a product.</p>}
      </div>
    </aside>
  );
}
