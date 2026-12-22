import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function QuotationPage() {
  return (
    <>
      <PageHeader title="Quotation" description="Cost breakdown, quotation and bill." />
      <EmptyState title="Not built yet">Costs, GST and the printable bill will go here.</EmptyState>
    </>
  );
}
