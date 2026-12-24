import { priceWithGst, stickerCode } from '@squarefoot/core';
import { Fragment, useState } from 'react';
import { Barcode } from '../components/Barcode';
import { LinkButton } from '../components/Button';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { Logo } from '../components/Logo';
import { OpenJobHere } from '../components/OpenJobButton';
import { PageHeader } from '../components/PageHeader';
import { PrintButton } from '../components/PrintButton';
import { SelectField } from '../components/SelectField';
import { Stepper } from '../components/Stepper';
import { Toggle } from '../components/Toggle';
import { wholeRupees } from '../format';
import { goTo, pageLink, usePagePart } from '../routes';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { useSettings } from '../state/SettingsContext';
import { useUnits } from '../state/useUnits';
import './StickersPage.css';

interface Sticker {
  code: string;
  name: string;
  size: string;
  /** Such as the price or the customer. The first is the largest. */
  lines: string[];
}

const PAPERS = [
  { value: 'a4', label: 'A4 sheet, 10 stickers of 99 × 57 mm', size: '210mm 297mm' },
  { value: 'roll100', label: 'Label printer, 100 × 50 mm', size: '100mm 50mm' },
  { value: 'roll75', label: 'Label printer, 75 × 50 mm', size: '75mm 50mm' },
] as const;
type Paper = (typeof PAPERS)[number]['value'];
const PER_SHEET = 10;
const MAX_COPIES = 200;

/** Stickers with a barcode: one for each unit of this job, or for the products list. */
export function StickersPage() {
  const isJob = usePagePart() !== 'products';
  const { can } = useSession();
  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Stickers"
          description={isJob ? 'One for each finished unit, for delivery and fitting. Scanning it in “Open a job” finds the job.' : 'For your standard products. Scanning it when adding a product puts it in the job.'}
          actions={<>
            {isJob && <OpenJobHere />}
            <LinkButton variant="secondary" href={isJob && can('jobs') ? pageLink('job') : pageLink('company', 'products')}>Back</LinkButton>
          </>}
        />
      </div>
      <Stickers key={isJob ? 'job' : 'products'} isJob={isJob} />
    </>
  );
}

function Stickers({ isJob }: { isJob: boolean }) {
  const { order, customers, catalogue } = useJob();
  const { gst } = useSettings().settings;
  const { sizesWithUnit } = useUnits();
  const [paper, setPaper] = useState<Paper>('a4');
  const [first, setFirst] = useState(1);
  const [copies, setCopies] = useState<Record<string, number>>({});
  const customer = customers.find((c) => c.id === order.customerId);

  const items = isJob
    ? order.products.map((product) => ({
      id: product.id, name: product.name, start: product.quantity,
      sticker: (i: number): Sticker => {
        // More than there are units gives the same ones again.
        const unit = (i % product.quantity) + 1;
        return {
          code: stickerCode(order, product, unit), name: product.name, size: sizesWithUnit(product.width, product.height, product.depth),
          lines: [
            customer?.name ?? '', `Job ${order.number}${product.quantity > 1 ? `, unit ${unit} of ${product.quantity}` : ''}`,
            customer?.address.replace(/\s*\n\s*/g, ', ') ?? '',
          ],
        };
      },
    }))
    : catalogue.map(({ id, code, product }) => ({
      id, name: `${product.name}, ${code}`, start: 1,
      sticker: (): Sticker => ({
        code, name: product.name, size: sizesWithUnit(product.width, product.height, product.depth),
        lines: product.fixedPrice ? [`${wholeRupees(priceWithGst(product.fixedPrice, gst))} incl. GST`] : [],
      }),
    }));
  const countOf = (item: { id: string; start: number }) => copies[item.id] ?? item.start;
  const stickers = items.flatMap((item) => Array.from({ length: countOf(item) }, (_, i) => item.sticker(i)));

  // On a sheet that was used before, the first places are left empty.
  const places = paper === 'a4' ? [...Array.from({ length: first - 1 }, () => null), ...stickers] : stickers;
  const perPage = paper === 'a4' ? PER_SHEET : 1;
  const pages = Array.from({ length: Math.ceil(places.length / perPage) }, (_, i) => places.slice(i * perPage, (i + 1) * perPage));

  return (
    <>
      <div className="no-print stack">
        <Toggle
          label="Stickers for" value={isJob ? 'job' : 'products'} onChange={(part) => goTo('stickers', part)}
          options={[{ value: 'job', label: `Job ${order.number}` }, { value: 'products', label: 'Products list' }]}
        />
        {items.length === 0 ? (
          <EmptyState title="No stickers yet">{isJob ? 'Add a product to the job first.' : 'Add products under My company first.'}</EmptyState>
        ) : (
          <Card title="What to print" aside={<PrintButton />}>
            <div className="stack">
              <div className="stickers__options">
                <SelectField label="Paper" options={[...PAPERS]} value={paper} onChange={setPaper} />
                {paper === 'a4' && <Stepper label="First free sticker on the sheet" min={1} max={PER_SHEET} value={first} onChange={setFirst} />}
              </div>
              <div className="stickers__options">
                {items.map((item) => (
                  <Stepper key={item.id} label={item.name} typed min={0} max={MAX_COPIES} value={countOf(item)} onChange={(n) => setCopies({ ...copies, [item.id]: n })} />
                ))}
              </div>
              <p className="field__hint">
                {stickers.length} {stickers.length === 1 ? 'sticker' : 'stickers'}. In the print window choose {paper === 'a4' ? 'A4' : 'the size of your labels'}, no margins, and scale 100%.
              </p>
            </div>
          </Card>
        )}
      </div>
      {/* Only while this screen is open. Browsers don't follow a page size that belongs to one element. */}
      <style>{`@page { size: ${PAPERS.find((p) => p.value === paper)!.size}; margin: 0; @bottom-left { content: none } @bottom-right { content: none } }`}</style>
      <div className="stickers">
        {pages.map((page, i) => (
          <div key={i} className={`stickers__page stickers__page--${paper}`}>
            {page.map((sticker, n) => <Fragment key={n}>{sticker ? <OneSticker {...sticker} /> : <div />}</Fragment>)}
          </div>
        ))}
      </div>
    </>
  );
}

function OneSticker({ code, name, size, lines: [first, ...rest] }: Sticker) {
  return (
    <div className="sticker">
      <div className="sticker__top">
        <span className="sticker__brand">
          <Logo kind="mark" />
          <span>SquareFoot <span className="sticker__suffix">Innovations</span></span>
        </span>
        <span>{size}</span>
      </div>
      <p className="sticker__name">{name}</p>
      {first && <p className="sticker__first">{first}</p>}
      {rest.filter(Boolean).map((line) => <p key={line} className="sticker__line">{line}</p>)}
      <Barcode text={code} />
    </div>
  );
}
