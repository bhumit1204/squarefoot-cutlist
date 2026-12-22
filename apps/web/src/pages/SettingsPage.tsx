import { Fragment, useState } from 'react';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { PageHeader } from '../components/PageHeader';
import { useSettings } from '../state/SettingsContext';
import { CompanyCard } from './settings/CompanyCard';
import { EdgeBandsCard } from './settings/EdgeBandsCard';
import { HardwareCard } from './settings/HardwareCard';
import { HingesCard } from './settings/HingesCard';
import { MaterialsCard } from './settings/MaterialsCard';
import { PricingCard } from './settings/PricingCard';
import { RulesCard } from './settings/RulesCard';

export function SettingsPage() {
  const { saved, reset } = useSettings();
  // A new key redraws every field, which also clears entries that weren't valid.
  const [resets, setResets] = useState(0);

  const resetAll = () => {
    if (!window.confirm('Replace all your settings with the samples? This cannot be undone.')) return;
    reset();
    setResets((n) => n + 1);
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Materials, rates and rules. Changes are saved as you type, in this browser only."
        actions={<Button onClick={resetAll}>Reset to samples</Button>}
      />
      {!saved && (
        <p role="alert">
          <Badge tone="error">This browser isn’t saving changes. They will be lost when you close the page.</Badge>
        </p>
      )}
      <Fragment key={resets}>
        <MaterialsCard />
        <EdgeBandsCard />
        <HardwareCard />
        <RulesCard />
        <HingesCard />
        <PricingCard />
        <CompanyCard />
      </Fragment>
    </>
  );
}
