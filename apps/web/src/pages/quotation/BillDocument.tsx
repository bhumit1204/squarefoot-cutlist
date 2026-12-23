import { formatDecimal, type Customer, type Order, type QuotationAmounts } from '@squarefoot/core';
import { Logo } from '../../components/Logo';
import { doorText } from '../../doorText';
import { amount, amountInWords, rupees } from '../../format';
import { stateName } from '../../states';
import type { DocumentKind } from '../../state/storage';
import { productColour } from '../../components/productColour';
import { useUnits } from '../../state/useUnits';
import { ProductSketch } from '../job/ProductSketch';
import './BillDocument.css';

interface Props {
  kind: DocumentKind;
  amounts: QuotationAmounts;
  order: Order;
  customer: Customer;
}

/** The quotation or bill as the customer sees it: one A4 page on screen, and the same on paper. */
export function BillDocument({ kind, amounts, order, customer }: Props) {
  const { company, gst, materials, laminates } = order.settingsSnapshot;
  const { size, unit, label: unitLabel } = useUnits();
  const title = kind === 'bill' ? 'Bill' : 'Quotation';
  const perSqft = amounts.pricing === 'sqft';
  const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  // Half of the rate can end in half a hundredth of a percent, so it needs 3 decimals.
  const halfRate = formatDecimal(gst * 5, 3);

  const taxes = amounts.gst.kind === 'sameState'
    ? [[`CGST ${halfRate}%`, amounts.gst.cgst], [`SGST ${halfRate}%`, amounts.gst.sgst]] as const
    : [[`IGST ${formatDecimal(gst, 2)}%`, amounts.gst.igst]] as const;

  return (
    <article className="bill" aria-label={title}>
      <p className="bill__watermark">DEMO — NOT A TAX INVOICE</p>

      <header className="bill__header">
        <div>
          <Logo />
          <p className="bill__address">{company.address}</p>
          {company.gstin && <p>GSTIN: {company.gstin}</p>}
          <p>State: {stateName(company.stateCode)}</p>
        </div>
        <h2 className="bill__title">{title}</h2>
      </header>

      <div className="bill__parties">
        <div>
          <h3 className="bill__label">{kind === 'bill' ? 'Bill to' : 'Prepared for'}</h3>
          <p className="bill__customer">{customer.name}</p>
          <p className="bill__address">{customer.address}</p>
          {customer.phone && <p>Phone: {customer.phone}</p>}
        </div>
        <dl className="bill__facts">
          <dt>Job number</dt>
          <dd>{order.number}</dd>
          <dt>Date</dt>
          <dd>{date}</dd>
          {customer.stateCode && (
            <>
              <dt>Place of supply</dt>
              <dd>{stateName(customer.stateCode)}</dd>
            </>
          )}
        </dl>
      </div>

      <table className="bill__items">
        <thead>
          <tr>
            <th scope="col">No.</th>
            <th scope="col">Drawing</th>
            <th scope="col">Item</th>
            <th scope="col" className="bill__number">Qty</th>
            {perSqft && <th scope="col" className="bill__number">Area (sq.ft.)</th>}
            {perSqft && <th scope="col" className="bill__number">Rate (₹)</th>}
            <th scope="col" className="bill__number">Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {amounts.lines.map((line, i) => {
            const product = order.products.find((p) => p.id === line.productId);
            const shutter = product && doorText(product) && materials.find((m) => m.id === product.shutterMaterialId);
            const finish = laminates.find((l) => l.id === product?.finish?.shutter?.outer);
            const nameOf = (item: { name: string; colour: string }) => [item.name, item.colour].filter(Boolean).join(', ');
            return (
              <tr key={line.productId ?? 'extras'}>
                <td>{i + 1}</td>
                <td className="bill__drawing">
                  {product && <ProductSketch product={product} settings={order.settingsSnapshot} colour={productColour(order, product.id)} size="bill" />}
                </td>
                <td>
                  <span className="bill__item-name">{line.description}</span>
                  {product && (
                    <span className="bill__item-detail">
                      {size(product.width)} W × {size(product.height)} H × {size(product.depth)} D{unit !== 'feet' && ` ${unitLabel}`}
                      {doorText(product) && `, ${doorText(product)}`}
                      {shutter && `. Shutters: ${nameOf(shutter)}`}
                      {shutter && finish && `, with ${nameOf(finish)}`}
                    </span>
                  )}
                </td>
                <td className="bill__number">{line.quantity}</td>
                {perSqft && <td className="bill__number">{product ? amount(line.sqftHundredths * line.quantity) : '–'}</td>}
                {perSqft && <td className="bill__number">{line.sqftRate ? amount(line.sqftRate) : '–'}</td>}
                <td className="bill__number">{amount(line.amount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="bill__summary">
        <div className="bill__words">
          <h3 className="bill__label">Total in words</h3>
          <p>{amountInWords(amounts.total)}</p>
        </div>
        <dl className="bill__totals">
          <dt>Amount before GST</dt>
          <dd>{amount(amounts.taxable)}</dd>
          {taxes.map(([label, tax]) => [<dt key={label}>{label}</dt>, <dd key={`${label} amount`}>{amount(tax)}</dd>])}
          <dt>Round off</dt>
          <dd>{amount(amounts.roundOff)}</dd>
          <dt className="bill__grand">Total</dt>
          <dd className="bill__grand">{rupees(amounts.total)}</dd>
        </dl>
      </div>

      <footer className="bill__signatures">
        <p>{kind === 'bill' ? 'Received by' : 'Accepted by'}</p>
        <p>For {company.name}</p>
      </footer>
    </article>
  );
}
