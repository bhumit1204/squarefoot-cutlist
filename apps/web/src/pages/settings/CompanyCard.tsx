import { GST_STATES, type Settings } from '@squarefoot/core';
import { SampleBadge } from '../../components/Badge';
import { Card } from '../../components/Card';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useSettings } from '../../state/SettingsContext';

const STATES = GST_STATES.map(({ code, name }) => ({ value: code, label: `${name} (${code})` }));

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
        <SelectField label="State" hint="Customers in this state pay CGST and SGST, others IGST" options={STATES} value={company.stateCode} onChange={(stateCode) => change({ stateCode })} />
      </div>
    </Card>
  );
}
