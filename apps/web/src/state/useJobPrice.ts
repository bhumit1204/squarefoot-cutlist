import { priceJob, type CostBreakdown, type Product, type QuotationAmounts, type UnplacedPanel } from '@squarefoot/core';
import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { useJob } from './JobContext';
import { useSession } from './SessionContext';
import { useSheetLayout } from './SheetLayoutContext';

interface Price {
  /** null if there is no layout. */
  sheets: number | null;
  /** Sheets of sunmica, which aren't counted in `sheets`. */
  laminateSheets: number;
  amounts: QuotationAmounts | null;
  /** The products that still need a rate for sq.ft. pricing. */
  noRate: Product[];
  /** What is used and has no price in Setup. */
  noPrice: string[];
  /** What it costs to make. Only for the owner. */
  cost?: CostBreakdown;
  /** Why there are no amounts. */
  reason?: string;
  /** Panels that fit on no sheet. */
  unplaced: UnplacedPanel[];
}
type Amounts = Pick<Price, 'amounts' | 'noRate' | 'noPrice' | 'cost'>;

const none = (reason?: string): Price => ({ sheets: null, laminateSheets: 0, amounts: null, noRate: [], noPrice: [], unplaced: [], ...(reason && { reason }) });

/** For staff who don't make quotations or bills. */
const NO_PRICES: Amounts = { amounts: null, noRate: [], noPrice: [] };

/** The amounts of the job on screen. null while they are worked out. */
function useAmounts(): Amounts | 'failed' | null {
  const { isOwner, can } = useSession();
  const seesPrices = can('quotations', 'bills');
  const { customers, order, pricing } = useJob();
  const layout = useSheetLayout();
  const stateCode = customers.find((c) => c.id === order.customerId)?.stateCode ?? '';
  const ready = layout.status === 'ready' && layout.result.unplaced.length === 0 ? layout : null;

  const own = useMemo(
    () => (isOwner && ready ? priceJob(ready.order, ready.result, { stateCode }, pricing) : null),
    [isOwner, ready, stateCode, pricing],
  );

  // Staff don't have the rates in their browser, so the server works it out for them.
  const [reply, setReply] = useState<{ of: unknown[]; amounts: Amounts | 'failed' } | null>(null);
  useEffect(() => {
    if (isOwner || !ready || !seesPrices) return;
    let isCurrent = true;
    const show = (amounts: Amounts | 'failed') => isCurrent && setReply({ of: [ready, stateCode, pricing], amounts });
    api<Amounts>('POST', '/price', { order: ready.order, perMaterial: ready.result.perMaterial, pricing, stateCode })
      .then(show, () => show('failed'));
    return () => {
      isCurrent = false;
    };
  }, [isOwner, seesPrices, ready, stateCode, pricing]);

  if (isOwner) return own;
  if (!seesPrices) return NO_PRICES;
  return reply && [ready, stateCode, pricing].every((x, i) => x === reply.of[i]) ? reply.amounts : null;
}

/** The price of the current job. While a change is worked out, it is the one from before, marked `old`. */
export function useJobPrice(): Price & { old: boolean } {
  const layout = useSheetLayout();
  const amounts = useAmounts();

  const now = useMemo<Price | null>(() => {
    switch (layout.status) {
      case 'working': return null;
      case 'empty': return none();
      case 'blocked': return none('Job isn’t ready yet');
      case 'failed': return none('Layout failed');
      case 'ready': {
        const { unplaced } = layout.result;
        const isLaminate = ({ materialId }: { materialId: string }) => layout.order.settingsSnapshot.laminates.some((l) => l.id === materialId);
        const laminateSheets = layout.result.sheets.filter(isLaminate).length;
        const counts = { sheets: layout.result.sheets.length - laminateSheets, laminateSheets, unplaced };
        if (unplaced.length > 0) return { ...counts, amounts: null, noRate: [], noPrice: [], reason: 'Some panels don’t fit' };
        if (!amounts) return null;
        if (amounts === 'failed') return { ...counts, amounts: null, noRate: [], noPrice: [], reason: 'No connection' };
        if (amounts === NO_PRICES) return { ...counts, ...amounts };
        return { ...counts, ...amounts, ...(!amounts.amounts && { reason: amounts.noPrice.length > 0 ? 'Price missing in Setup' : 'Sq.ft. rate missing' }) };
      }
    }
  }, [layout, amounts]);

  const [shown, setShown] = useState<Price>(() => none());
  if (now && now !== shown) setShown(now);
  return { ...shown, old: !now };
}
