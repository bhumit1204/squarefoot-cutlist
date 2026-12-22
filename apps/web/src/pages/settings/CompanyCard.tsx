import type { Settings } from '@squarefoot/core';
import { SampleBadge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { STATE_OPTIONS } from '../../states';
import { useSettings } from '../../state/SettingsContext';

export function CompanyCard() {
  const { settings, update } = useSettings();
  const { company } = settings;
  const change = (changes: Partial<Settings['company']>) =>
    update({ company: { ...company, ...changes } });

  return (
    <Card title="Company" description="Printed on every cut list, quotation and bill." aside={<SampleBadge />}>
      <div className="form-grid">
        <TextField label="Address" rows={3} value={company.address} onChange={(address) => change({ address })} />
        <TextField label="GSTIN" value={company.gstin} onChange={(gstin) => change({ gstin })} />
        <SelectField label="State" hint="Customers in this state pay CGST and SGST, others IGST" options={STATE_OPTIONS} value={company.stateCode} onChange={(stateCode) => change({ stateCode })} />
      </div>
    </Card>
  );
}
