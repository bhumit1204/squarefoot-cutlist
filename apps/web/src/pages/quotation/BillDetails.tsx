import type { Customer } from '@squarefoot/core';
import { useState } from 'react';
import { Card } from '../../components/Card';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { STATE_OPTIONS } from '../../states';
import { useJob } from '../../state/JobContext';
import { updateRecord } from '../../state/records';

/** Asks for what a bill needs and a quotation doesn't. Nothing if it was all known already. */
export function BillDetails({ customer }: { customer: Customer }) {
  const { customers, update } = useJob();
  // Decided once, so that the fields don't disappear while they are filled in.
  const [ask] = useState(() => ({ state: !customer.stateCode, address: !customer.address }));
  if (!ask.state && !ask.address) return null;
  const save = (changes: Partial<Customer>) =>
    update({ customers: updateRecord(customers, customer.id, changes) });

  return (
    <div className="no-print">
      <Card title="Details for the bill" description={`For ${customer.name}. The state decides the GST. The address can be left out.`}>
        <div className="form-grid">
          {ask.state && (
            <SelectField
              label="State" value={customer.stateCode} onChange={(stateCode) => save({ stateCode })}
              options={customer.stateCode ? STATE_OPTIONS : [{ value: '', label: 'Choose a state…' }, ...STATE_OPTIONS]}
            />
          )}
          {ask.address && <TextField label="Address" rows={3} value={customer.address} onChange={(address) => save({ address })} />}
        </div>
      </Card>
    </div>
  );
}
