import { doorText, formatDecimal, type DocumentCustomer, type DocumentKind, type DocumentOrder, type QuotationAmounts } from '@squarefoot/core';
import { amount, amountInWords, longDate, rupees } from '../../format';
import { stateName } from '../../states';
import { productColour } from '../../components/productColour';
import { UnitContext, useUnits } from '../../state/useUnits';
import { ProductSketch } from '../job/ProductSketch';
import { DocumentHeader } from './DocumentHeader';
import './BillDocument.css';

interface Props {
  kind: DocumentKind;
  amounts: QuotationAmounts;
  order: DocumentOrder;
  customer: DocumentCustomer;
  /** In India, as '2026-12-23'. */
  date: string;
  /** With its revision. undefined if it isn't saved yet. */
  number?: string;
  /** Not a real one. */
  demo: boolean;
  cancelled?: boolean;
  /** Received before the bill was made. */
  advance?: number | undefined;
}

/** The quotation or bill as the customer sees it: one A4 page on screen, and the same on paper. */
export function BillDocument(props: Props) {
  return <UnitContext value={props.order.settingsSnapshot.units}><Page {...props} /></UnitContext>;
}

function Page({ kind, amounts, order, customer, date, number, demo, cancelled, advance = 0 }: Props) {
  const { company, gst, materials, laminates } = order.settingsSnapshot;
  const { size, unit, label: unitLabel } = useUnits();
  const isBill = kind === 'bill';
  const title = isBill ? (demo ? 'Bill' : 'Tax invoice') : 'Quotation';
  const watermark = cancelled ? 'CANCELLED' : demo ? 'DEMO — NOT A TAX INVOICE' : number ? null : 'DRAFT';
  const bank = [
    ['Bank', company.bankName], ['Account name', company.accountName], ['Account number', company.accountNumber],
    ['IFSC', company.ifsc], ['UPI', company.upiId],
  ].filter(([, value]) => value);
  const perSqft = amounts.pricing === 'sqft';
  // Half of the rate can end in half a hundredth of a percent, so it needs 3 decimals.
  const halfRate = formatDecimal(gst * 5, 3);

  const taxes = amounts.gst.kind === 'sameState'
    ? [[`CGST ${halfRate}%`, amounts.gst.cgst], [`SGST ${halfRate}%`, amounts.gst.sgst]] as const
    : [[`IGST ${formatDecimal(gst, 2)}%`, amounts.gst.igst]] as const;

  return (
    <article className="bill" aria-label={title}>
      {watermark && <p className="bill__watermark">{watermark}</p>}

      <DocumentHeader title={title} company={company} />

      <div className="bill__parties">
        <div>
          <h3 className="bill__label">{isBill ? 'Bill to' : 'Prepared for'}</h3>
          <p className="bill__customer">{customer.name}</p>
          <p className="bill__address">{customer.address}</p>
          {customer.phone && <p>Phone: {customer.phone}</p>}
          {customer.gstin && <p>GSTIN: {customer.gstin}</p>}
        </div>
        <dl className="bill__facts">
          <dt>{title} number</dt>
          <dd>{number ?? 'Given when saved'}</dd>
          <dt>Job number</dt>
          <dd>{order.number}</dd>
          <dt>Date</dt>
          <dd>{longDate(date)}</dd>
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
            {!isBill && <th scope="col">Drawing</th>}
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
                {!isBill && (
                  <td className="bill__drawing">
                    {product && <ProductSketch product={product} settings={order.settingsSnapshot} colour={productColour(order, product.id)} size="bill" />}
                  </td>
                )}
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
                  {isBill && company.hsn && <span className="bill__item-hsn">HSN {company.hsn}</span>}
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
          {bank.length > 0 && (
            <>
              <h3 className="bill__label bill__label--later">Pay to</h3>
              <dl className="bill__bank">
                {bank.map(([label, value]) => [<dt key={label}>{label}</dt>, <dd key={`${label} value`}>{value}</dd>])}
              </dl>
            </>
          )}
        </div>
        <dl className="bill__totals">
          <dt>Amount before GST</dt>
          <dd>{amount(amounts.taxable)}</dd>
          {taxes.map(([label, tax]) => [<dt key={label}>{label}</dt>, <dd key={`${label} amount`}>{amount(tax)}</dd>])}
          <dt>Round off</dt>
          <dd>{amount(amounts.roundOff)}</dd>
          <dt className="bill__grand">Total</dt>
          <dd className="bill__grand">{rupees(amounts.total)}</dd>
          {isBill && advance > 0 && (
            <>
              <dt>Advance received</dt>
              <dd>{amount(advance)}</dd>
              <dt><strong>{advance > amounts.total ? 'To be returned' : 'Balance to pay'}</strong></dt>
              <dd><strong>{rupees(Math.abs(amounts.total - advance))}</strong></dd>
            </>
          )}
        </dl>
      </div>

      {company.terms && (
        <div className="bill__terms">
          <h3 className="bill__label">Terms</h3>
          <p>{company.terms}</p>
        </div>
      )}

      <footer className="bill__signatures">
        <p>{isBill ? 'Received by' : 'Accepted by'}</p>
        <p>For {company.name}</p>
      </footer>
    </article>
  );
}
