import { Fragment, useState } from 'react';
import { Button } from '../components/Button';
import { SaveWarning } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { useSettings } from '../state/SettingsContext';
import { CompanyCard } from './settings/CompanyCard';
import { EdgeBandsCard } from './settings/EdgeBandsCard';
import { HardwareCard } from './settings/HardwareCard';
import { HingesCard } from './settings/HingesCard';
import { LaminatesCard } from './settings/LaminatesCard';
import { MaterialsCard } from './settings/MaterialsCard';
import { PricingCard } from './settings/PricingCard';
import { RulesCard } from './settings/RulesCard';
import { SizePresetsCard } from './settings/SizePresetsCard';
import { UnitsCard } from './settings/UnitsCard';

export function SettingsPage() {
  const { saved, reset } = useSettings();
  // A new key redraws every field, which also clears entries that weren't valid.
  const [resets, setResets] = useState(0);

  const resetAll = () => {
    if (!window.confirm('Replace everything in Setup with the samples? This cannot be undone.')) return;
    reset();
    setResets((n) => n + 1);
  };

  return (
    <>
      <PageHeader
        title="Setup"
        description="For the owner: units, materials, rates, rules and common sizes. Changes are saved as you type, in this browser only."
        actions={<Button onClick={resetAll}>Reset to samples</Button>}
      />
      <SaveWarning saved={saved} />
      <Fragment key={resets}>
        <UnitsCard />
        <MaterialsCard />
        <LaminatesCard />
        <EdgeBandsCard />
        <HardwareCard />
        <SizePresetsCard />
        <RulesCard />
        <HingesCard />
        <PricingCard />
        <CompanyCard />
      </Fragment>
    </>
  );
}
