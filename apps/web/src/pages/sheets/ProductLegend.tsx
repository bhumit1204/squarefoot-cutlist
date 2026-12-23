import type { Order } from '@squarefoot/core';
import { productColour } from '../../components/productColour';
import './ProductLegend.css';

/** What the colours in the drawings mean. */
export function ProductLegend({ order }: { order: Order }) {
  const hasManual = order.panels.some((p) => p.productId === null && !p.belongsTo);
  return (
    <ul className="product-legend" aria-label="Colours in the drawings">
      {order.products.map((product) => (
        <li key={product.id} className="product-legend__item">
          <span className={`product-legend__swatch ${productColour(order, product.id)}`} />
          {product.name}
        </li>
      ))}
      {hasManual && (
        <li className="product-legend__item">
          <span className={`product-legend__swatch ${productColour(order, null)}`} />
          Added by hand
        </li>
      )}
      <li className="product-legend__item">
        <span className="product-legend__swatch product-legend__swatch--offcut" />
        Usable offcut
      </li>
      <li className="product-legend__item">
        <span className="product-legend__swatch product-legend__swatch--waste" />
        Waste
      </li>
    </ul>
  );
}
