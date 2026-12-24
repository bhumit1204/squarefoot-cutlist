import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  amountInWords, doorText, formatDecimal, formatLength, frontView, GST_STATES, LOGO, UNIT_LABEL, type Product, type SavedDocument, type Settings,
} from '@squarefoot/core';
import PDFDocument from 'pdfkit';

/** Next to the bundled server on Vercel, and one folder up otherwise. The font has ₹ and Hindi. */
const FONTS = [join(import.meta.dirname, 'fonts'), join(import.meta.dirname, '../fonts')].find((folder) => existsSync(folder))!;

const PAGE = { width: 595.28, height: 841.89, margin: 42 };
const RIGHT = PAGE.width - PAGE.margin;
const WIDTH = RIGHT - PAGE.margin;
const FOOT = 60;
const INK = '#171c26';
const MUTED = '#5c616b';
const GREEN = LOGO.colour;
const LINE = '#ccc7bd';
const LOGO_WIDTH = 145;
/** The same as --color-product-1 to 8 and other in tokens.css. */
const PRODUCT_COLOURS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const OTHER_COLOUR = '#7f7a6f';
/** The largest a product is drawn. */
const DRAWING = { width: 78, height: 66 };

type Font = 'regular' | 'bold';
type Pdf = InstanceType<typeof PDFDocument>;

const amount = (paise: number) => (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const longDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const stateName = (code: string) => `${GST_STATES.find((s) => s.code === code)?.name ?? ''} (${code})`;

/** Breaks a text into lines that fit, and words that are too long as well. */
function wrap(pdf: Pdf, text: string, font: Font, size: number, width: number): string[] {
  pdf.font(font).fontSize(size);
  const fits = (line: string) => pdf.widthOfString(line) <= width;
  return text.split(/\r?\n/).flatMap((paragraph) => {
    const lines: string[] = [];
    let line = '';
    for (let word of paragraph.replaceAll('\t', ' ').split(' ')) {
      if (fits(line ? `${line} ${word}` : word)) {
        line = line ? `${line} ${word}` : word;
        continue;
      }
      if (line) lines.push(line);
      while (!fits(word)) {
        let n = word.length - 1;
        while (n > 1 && !fits(word.slice(0, n))) n--;
        lines.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    return [...lines, line];
  });
}

/** The product from the front, in the middle of a space of the size of DRAWING. */
function drawProduct(pdf: Pdf, product: Product, settings: Settings, colour: string, left: number, top: number) {
  const scale = Math.min(DRAWING.width / product.width, DRAWING.height / product.height);
  const [x, y] = [left + (DRAWING.width - product.width * scale) / 2, top + (DRAWING.height - product.height * scale) / 2];
  // A light shade of the colour, as if it were mixed with white
  const light = `#${[1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(colour.slice(i, i + 2), 16)) * 0.24).toString(16).padStart(2, '0')).join('')}`;
  const [fill, stroke, thickness] = [
    { body: '#f3f0ea', board: '#f3f0ea', door: light }, { door: colour, handle: INK } as Record<string, string>, { handle: 1.8, hidden: 0.6 } as Record<string, number>,
  ];
  for (const { part, box, line } of frontView(product, settings)) {
    pdf.save().lineWidth(thickness[part] ?? 0.9).strokeColor(stroke[part] ?? MUTED).lineCap(part === 'handle' ? 'round' : 'butt');
    if (part === 'hidden') pdf.dash(2.5, { space: 2 });
    if (line) pdf.moveTo(x + line.x1 * scale, y + line.y1 * scale).lineTo(x + line.x2 * scale, y + line.y2 * scale).stroke();
    else {
      pdf.rect(x + box.x * scale, y + box.y * scale, box.width * scale, box.height * scale);
      if (part === 'hidden') pdf.stroke();
      else pdf.fillColor(fill[part]).fillAndStroke();
    }
    pdf.restore();
  }
}

/** A saved bill or quotation as a PDF with the same figures as on screen. Only quotations have drawings. */
export async function billPdf(saved: SavedDocument): Promise<Uint8Array> {
  const { amounts, customer, order } = saved;
  const { company, gst, materials, laminates, units } = order.settingsSnapshot;
  const isBill = saved.kind === 'bill';
  const title = isBill ? (saved.demo ? 'Bill' : 'Tax invoice') : 'Quotation';
  const number = saved.number + (saved.revision > 1 ? ` (revision ${saved.revision})` : '');

  const time = new Date(saved.cancelled?.at ?? saved.createdAt);
  const pdf = new PDFDocument({
    size: 'A4', margin: 0, bufferPages: true, autoFirstPage: false, font: join(FONTS, 'NotoSans-Regular.ttf'),
    // The same bill always gives the same dates.
    info: { Title: `${title} ${number}`, Author: company.name, CreationDate: time, ModDate: time },
  });
  const parts: Buffer[] = [];
  const file = new Promise<Buffer>((done, fail) => {
    pdf.on('data', (part: Buffer) => parts.push(part)).on('end', () => done(Buffer.concat(parts))).on('error', fail);
  });
  pdf.registerFont('regular', join(FONTS, 'NotoSans-Regular.ttf')).registerFont('bold', join(FONTS, 'NotoSans-Bold.ttf'));

  /** How far down the page the next thing goes. */
  let y = 0;
  interface Style { font?: Font; size?: number; color?: string; width?: number; right?: boolean }
  /** Writes a text at x, from `top` down, and returns where it ends. */
  const write = (text: string, x: number, top: number, { font = 'regular', size = 9, color = INK, width = WIDTH, right }: Style = {}): number => {
    let at = top;
    for (const line of wrap(pdf, text, font, size, width)) {
      at += size * 1.4;
      pdf.fillColor(color).text(line, right ? x - pdf.widthOfString(line) : x, at - size * 0.3, { lineBreak: false, baseline: 'alphabetic' });
    }
    return at;
  };
  const lineAcross = (from: number, to: number, at: number, color: string, thickness: number) =>
    pdf.moveTo(from, at).lineTo(to, at).lineWidth(thickness).stroke(color);
  const rule = (at: number, color = LINE, thickness = 0.6) => lineAcross(PAGE.margin, RIGHT, at, color, thickness);
  const newPage = () => {
    pdf.addPage();
    y = PAGE.margin;
    const mark = saved.cancelled ? 'CANCELLED' : saved.demo ? 'DEMO' : null;
    if (!mark) return;
    pdf.save().rotate(-40, { origin: [PAGE.width / 2, PAGE.height / 2] }).font('bold').fontSize(70).fillColor('#e6e6e6');
    pdf.text(mark, (PAGE.width - pdf.widthOfString(mark)) / 2, PAGE.height / 2, { lineBreak: false }).restore();
  };
  /** Starts a new page if there isn't this much room left. */
  const need = (height: number) => {
    if (y + height <= PAGE.height - FOOT) return false;
    newPage();
    return true;
  };

  newPage();
  pdf.save().translate(PAGE.margin, y).scale(LOGO_WIDTH / LOGO.width);
  pdf.path(LOGO.mark + LOGO.name + LOGO.tagline).fill(LOGO.colour, 'even-odd').restore();
  let right = write(title, RIGHT, y - 4, { font: 'bold', size: 16, color: GREEN, right: true });
  right = write(company.name, RIGHT, right + 2, { font: 'bold', size: 10, width: 320, right: true });
  const contact = [company.phone, company.email].filter(Boolean).join(', ');
  for (const line of [company.address, company.gstin && `GSTIN: ${company.gstin}`, `State: ${stateName(company.stateCode)}`, contact]) {
    if (line) right = write(line, RIGHT, right, { width: 320, right: true });
  }
  y = Math.max(y + (LOGO_WIDTH * LOGO.fullHeight) / LOGO.width, right) + 10;
  rule(y, GREEN, 2);
  y += 8;

  let left = write(isBill ? 'Bill to' : 'Prepared for', PAGE.margin, y, { size: 8, color: MUTED });
  left = write(customer.name, PAGE.margin, left, { font: 'bold', size: 11, width: 260 });
  for (const line of [customer.address, customer.phone && `Phone: ${customer.phone}`, customer.gstin && `GSTIN: ${customer.gstin}`]) {
    if (line) left = write(line, PAGE.margin, left, { width: 260 });
  }
  let facts = y;
  for (const [label, value] of [
    [`${title} number`, number], ['Date', longDate(saved.date)], ['Job number', saved.jobNumber],
    ...(customer.stateCode ? [['Place of supply', stateName(customer.stateCode)]] : []),
  ] as [string, string][]) {
    write(label, 330, facts, { color: MUTED });
    facts = write(value, 430, facts, { width: RIGHT - 430 });
  }
  y = Math.max(left, facts) + 14;

  const perSqft = amounts.pricing === 'sqft';
  const column = perSqft ? { qty: 340, area: 400, rate: 465 } : { qty: 440, area: 0, rate: 0 };
  const drawingAt = PAGE.margin + 24;
  const itemAt = isBill ? drawingAt : drawingAt + DRAWING.width + 12;
  const itemWidth = column.qty - 32 - itemAt;
  const heading = () => {
    const style: Style = { font: 'bold', size: 8, color: GREEN };
    write('No.', PAGE.margin, y, style);
    if (!isBill) write('Drawing', drawingAt, y, style);
    write('Item', itemAt, y, style);
    write('Qty', column.qty, y, { ...style, right: true });
    if (perSqft) {
      write('Sq.ft.', column.area, y, { ...style, right: true });
      write('Rate (₹)', column.rate, y, { ...style, right: true });
    }
    y = write('Amount (₹)', RIGHT, y, { ...style, right: true }) + 3;
    rule(y, GREEN);
    y += 4;
  };
  heading();
  amounts.lines.forEach((line, i) => {
    const product = order.products.find((p) => p.id === line.productId);
    const shutter = product && doorText(product) && materials.find((m) => m.id === product.shutterMaterialId);
    const finish = laminates.find((l) => l.id === product?.finish?.shutter?.outer);
    const nameOf = (item: { name: string; colour: string }) => [item.name, item.colour].filter(Boolean).join(', ');
    const length = (mm: number) => formatLength(mm, units);
    const detail = product && [
      `${length(product.width)} W × ${length(product.height)} H × ${length(product.depth)} D${units === 'feet' ? '' : ` ${UNIT_LABEL[units]}`}`,
      doorText(product) && `, ${doorText(product)}`,
      shutter && `. Shutters: ${nameOf(shutter)}`,
      shutter && finish && `, with ${nameOf(finish)}`,
    ].filter(Boolean).join('');
    const drawingHeight = !isBill && product ? DRAWING.height + 4 : 0;
    const height = Math.max(drawingHeight + 8, wrap(pdf, line.description, 'bold', 9, itemWidth).length * 12.6 + (detail ? wrap(pdf, detail, 'regular', 8, itemWidth).length * 11.2 : 0) + 22);
    if (need(height)) heading();
    write(String(i + 1), PAGE.margin, y);
    if (drawingHeight) {
      const at = order.products.indexOf(product!);
      drawProduct(pdf, product!, order.settingsSnapshot, PRODUCT_COLOURS[at] ?? OTHER_COLOUR, drawingAt, y + 2);
    }
    let end = write(line.description, itemAt, y, { font: 'bold', width: itemWidth });
    if (detail) end = write(detail, itemAt, end, { size: 8, color: MUTED, width: itemWidth });
    if (isBill && company.hsn) end = write(`HSN ${company.hsn}`, itemAt, end, { size: 8, color: MUTED });
    write(String(line.quantity), column.qty, y, { right: true });
    if (perSqft) {
      write(product ? amount(line.sqftHundredths * line.quantity) : '–', column.area, y, { right: true });
      write(line.sqftRate ? amount(line.sqftRate) : '–', column.rate, y, { right: true });
    }
    write(amount(line.amount), RIGHT, y, { right: true });
    y = Math.max(end, y + drawingHeight) + 4;
    rule(y);
    y += 4;
  });

  const half = formatDecimal(gst * 5, 3);
  const totals: [string, string, boolean?][] = [
    ['Amount before GST', amount(amounts.taxable)],
    ...(amounts.gst.kind === 'sameState'
      ? [[`CGST ${half}%`, amount(amounts.gst.cgst)], [`SGST ${half}%`, amount(amounts.gst.sgst)]] as [string, string][]
      : [[`IGST ${formatDecimal(gst, 2)}%`, amount(amounts.gst.igst)]] as [string, string][]),
    ['Round off', amount(amounts.roundOff)],
    ['Total', `₹${amount(amounts.total)}`, true],
  ];
  if (isBill && saved.advance) {
    totals.push(['Advance received', amount(saved.advance)]);
    totals.push([saved.advance > amounts.total ? 'To be returned' : 'Balance to pay', `₹${amount(Math.abs(amounts.total - saved.advance))}`, true]);
  }
  const bank = ([
    ['Bank', company.bankName], ['Account name', company.accountName], ['Account number', company.accountNumber], ['IFSC', company.ifsc], ['UPI', company.upiId],
  ] as [string, string][]).filter(([, value]) => value);
  need(Math.max(totals.length * 17, 60 + bank.length * 13) + 20);
  y += 8;
  let sums = y;
  for (const [label, value, strong] of totals) {
    const style: Style = strong ? { font: 'bold', size: 11 } : {};
    write(label, 340, sums, style);
    sums = write(value, RIGHT, sums, { ...style, right: true }) + 2;
  }
  left = write('Total in words', PAGE.margin, y, { size: 8, color: MUTED });
  left = write(amountInWords(amounts.total), PAGE.margin, left, { font: 'bold', width: 260 });
  if (bank.length > 0) {
    left = write('Pay to', PAGE.margin, left + 8, { size: 8, color: MUTED });
    for (const [label, value] of bank) {
      write(label, PAGE.margin, left, { size: 8, color: MUTED });
      left = write(value, PAGE.margin + 85, left, { size: 8, width: 185 });
    }
  }
  y = Math.max(left, sums) + 12;

  if (company.terms) {
    need(40);
    y = write('Terms', PAGE.margin, y, { size: 8, color: MUTED });
    for (const line of wrap(pdf, company.terms, 'regular', 8, WIDTH)) {
      need(14);
      y = write(line, PAGE.margin, y, { size: 8 });
    }
  }
  if (saved.cancelled) {
    need(30);
    y = write(`Cancelled on ${longDate(new Date(Date.parse(saved.cancelled.at) + 330 * 60_000).toISOString().slice(0, 10))}: ${saved.cancelled.reason}`, PAGE.margin, y + 6, { font: 'bold' });
  }
  need(70);
  const sign = Math.min(PAGE.height - FOOT - 14, Math.max(y + 50, PAGE.height - 110));
  for (const [text, x] of [[isBill ? 'Received by' : 'Accepted by', PAGE.margin], [`For ${company.name}`, RIGHT - 170]] as [string, number][]) {
    lineAcross(x, x + 170, sign, INK, 0.8);
    write(text, x, sign + 2, { width: 170 });
  }

  const { count } = pdf.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    pdf.switchToPage(i);
    write(`${number}   Page ${i + 1} of ${count}`, PAGE.margin, PAGE.height - 38, { size: 7.5, color: MUTED });
  }
  pdf.end();
  return file;
}
