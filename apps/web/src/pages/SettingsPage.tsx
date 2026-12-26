import { LinkButton } from '../components/Button';
import { PageHeader } from '../components/PageHeader';
import { SetupNotice } from '../components/SetupNotice';
import { pageLink } from '../routes';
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
  return (
    <>
      <PageHeader
        title="Setup"
        description="For the owner: units, materials, rates, rules and common sizes. Changes are saved as you type, for everyone."
        actions={<>
          <LinkButton variant="secondary" href={pageLink('guide')}>Guided setup</LinkButton>
          <LinkButton variant="secondary" href={pageLink('import')}>Import from Excel</LinkButton>
        </>}
      />
      <SetupNotice />
      <UnitsCard />
      <MaterialsCard />
      <LaminatesCard />
      <EdgeBandsCard />
      <HardwareCard />
      <SizePresetsCard />
      <RulesCard />
      <HingesCard />
      <PricingCard />
    </>
  );
}
