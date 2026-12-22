import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function CutListPage() {
  return (
    <>
      <PageHeader title="Cut list" description="Every panel in the job, grouped by material." />
      <EmptyState title="Not built yet">The panel table and edge band totals will go here.</EmptyState>
    </>
  );
}
