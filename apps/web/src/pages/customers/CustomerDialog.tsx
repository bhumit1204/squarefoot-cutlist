import type { Customer } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { detailsOf, gstinError, MoreCustomerFields, NO_DETAILS, type CustomerDetails } from '../../components/CustomerFields';
import { Checkbox } from '../../components/Checkbox';
import { Dialog } from '../../components/Dialog';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { useJob } from '../../state/JobContext';
import { newRecord, updateRecord } from '../../state/records';
import { useSession } from '../../state/SessionContext';

/** Adds a customer, or changes one. Nothing is kept before Save. */
export function CustomerDialog({ customer, onSaved, onClose }: { customer?: Customer; onSaved?: (id: string) => void; onClose: () => void }) {
  const { customers, update } = useJob();
  const [details, setDetails] = useState<CustomerDetails>(() => (customer ? detailsOf(customer) : NO_DETAILS));
  const { toldStages } = useSession();
  const [updates, setUpdates] = useState(!customer?.noUpdates);
  const change = (changes: Partial<CustomerDetails>) => setDetails((d) => ({ ...d, ...changes }));
  const digits = (phone: string) => phone.replace(/\D/g, '').slice(-10);
  const same = digits(details.phone).length === 10 && customers.find((c) => c.id !== customer?.id && digits(c.phone) === digits(details.phone));

  const save = () => {
    const all = { ...details, noUpdates: !updates };
    const id = customer?.id ?? newRecord().id;
    update({ customers: customer ? updateRecord(customers, id, all) : [{ ...newRecord(), ...all, id }, ...customers] });
    onClose();
    onSaved?.(id);
  };
  return (
    <Dialog
      title={customer ? `Edit ${customer.name}` : 'New customer'} onClose={onClose}
      description="Only the name is needed. A bill also needs the state."
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!details.name || Boolean(gstinError(details))} onClick={save}>Save</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextField label="Name" selectOnMount value={details.name} onChange={(name) => change({ name })} />
        <TextField label="Phone" value={details.phone} onChange={(phone) => change({ phone })} />
        <MoreCustomerFields value={details} onChange={change} />
      </div>
      {toldStages && <Checkbox label="Agrees to WhatsApp messages about the order" checked={updates} onChange={setUpdates} />}
      {same && <Notice tone="warning">{same.name} has this phone number already.</Notice>}
      {customer && <p>Bills and quotations that were made already stay as they are.</p>}
    </Dialog>
  );
}
