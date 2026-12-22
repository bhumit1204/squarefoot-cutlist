import { SampleBadge } from '../components/Badge';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';

export function SettingsPage() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Materials, rates and cutting rules."
        actions={<SampleBadge />}
      />
      <EmptyState title="Not built yet">Editable materials, rates, cutting rules and GST will go here.</EmptyState>
    </>
  );
}
