import type { QuotationAmounts, UnplacedPanel } from '@squarefoot/core';
import { useMemo, useState } from 'react';
import { useJob } from './JobContext';
import { priceJob } from './priceJob';
import { useSheetLayout } from './SheetLayoutContext';

interface Price {
  /** null if there is no layout. */
  sheets: number | null;
  /** Sheets of sunmica, which aren't counted in `sheets`. */
  laminateSheets: number;
  amounts: QuotationAmounts | null;
  /** Why there are no amounts. */
  reason?: string;
  /** Panels that fit on no sheet. */
  unplaced: UnplacedPanel[];
}

const none = (reason?: string): Price => ({ sheets: null, laminateSheets: 0, amounts: null, unplaced: [], ...(reason && { reason }) });

/** The price of the current job. While a change is worked out, it is the one from before, marked `old`. */
export function useJobPrice(): Price & { old: boolean } {
  const { customers, order, pricing } = useJob();
  const layout = useSheetLayout();
  const customer = customers.find((c) => c.id === order.customerId);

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
        const sheets = layout.result.sheets.length - laminateSheets;
        if (unplaced.length > 0) return { sheets, laminateSheets, amounts: null, unplaced, reason: 'Some panels don’t fit' };
        const { amounts } = priceJob(layout.order, layout.result, customer, pricing);
        return { sheets, laminateSheets, amounts, unplaced, ...(!amounts && { reason: 'Sq.ft. rate missing' }) };
      }
    }
  }, [layout, customer, pricing]);

  const [shown, setShown] = useState<Price>(() => none());
  if (now && now !== shown) setShown(now);
  return { ...shown, old: !now };
}
