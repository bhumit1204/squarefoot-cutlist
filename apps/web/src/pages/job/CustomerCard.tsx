import { GST_STATES, type Customer } from '@squarefoot/core';
import { Fragment, useState } from 'react';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DeleteButton } from '../../components/DeleteButton';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useJob } from '../../state/JobContext';
import { newRecord, updateRecord } from '../../state/records';

const STATES = GST_STATES.map(({ code, name }) => ({ value: code, label: `${name} (${code})` }));

export function CustomerCard() {
  const { customers, order, update, updateOrder } = useJob();
  const [addedId, setAddedId] = useState<string | null>(null);
  const customer = customers.find((c) => c.id === order.customerId);
  const homeState = order.settingsSnapshot.company.stateCode;

  const change = (changes: Partial<Customer>) =>
    update({ customers: updateRecord(customers, customer!.id, changes) });

  const add = () => {
    const added: Customer = {
      ...newRecord(), name: 'New customer', phone: '', address: '', stateCode: homeState,
    };
    setAddedId(added.id);
    update({ customers: [...customers, added] });
    updateOrder({ customerId: added.id });
  };

  const remove = () => {
    if (!window.confirm(`Delete ${customer!.name} from the customer list?`)) return;
    update({ customers: customers.filter((c) => c.id !== customer!.id) });
    updateOrder({ customerId: null });
  };

  return (
    <Card
      title="Customer"
      aside={
        <div className="row">
          {customer && <DeleteButton name={customer.name} onClick={remove} />}
          <Button onClick={add}>Add customer</Button>
        </div>
      }
    >
      <div className="form-grid">
        <SelectField
          label="Customer for this job"
          value={customer?.id ?? ''}
          options={[
            ...(customer ? [] : [{ value: '', label: 'Choose a customer…' }]),
            ...customers.map((c) => ({ value: c.id, label: c.name })),
          ]}
          onChange={(customerId) => updateOrder({ customerId })}
        />
        {customer && (
          // The key gives each customer fresh fields.
          <Fragment key={customer.id}>
            <TextField label="Name" required selectOnMount={customer.id === addedId} value={customer.name} onChange={(name) => change({ name })} />
            <TextField label="Phone" value={customer.phone} onChange={(phone) => change({ phone })} />
            <SelectField
              label="State" options={STATES}
              hint={customer.stateCode === homeState ? 'Same state: CGST and SGST' : 'Other state: IGST'}
              value={customer.stateCode} onChange={(stateCode) => change({ stateCode })}
            />
            <TextField label="Address" rows={3} value={customer.address} onChange={(address) => change({ address })} />
          </Fragment>
        )}
      </div>
    </Card>
  );
}
