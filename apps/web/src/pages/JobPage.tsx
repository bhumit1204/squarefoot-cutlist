import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function JobPage() {
  return (
    <>
      <PageHeader title="Job" description="Choose a customer and add the products to make." />
      <EmptyState title="Not built yet">The customer list and product templates will go here.</EmptyState>
    </>
  );
}
