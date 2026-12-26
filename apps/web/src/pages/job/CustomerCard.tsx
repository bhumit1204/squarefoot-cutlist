import type { Customer } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { detailsOf, MoreCustomerFields, NO_DETAILS, type CustomerDetails } from '../../components/CustomerFields';
import { DeleteButton } from '../../components/DeleteButton';
import { TextField } from '../../components/TextField';
import { stateName } from '../../states';
import { useJob } from '../../state/JobContext';
import { newRecord, updateRecord } from '../../state/records';
import './CustomerCard.css';

const MATCHES_SHOWN = 4;

/** @param startTyping puts the cursor in the name field, for a job that was just started */
export function CustomerCard({ startTyping }: { startTyping: boolean }) {
  const { customers, jobs, order, update, updateOrder } = useJob();
  const customer = customers.find((c) => c.id === order.customerId);
  // Someone being typed in stays in the quick fields, so that nothing moves while typing.
  const [addingId, setAddingId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [editing, setEditing] = useState(false);

  const save = (changes: Partial<Customer>) =>
    update({ customers: updateRecord(customers, customer!.id, changes) });
  const remove = () => {
    const others = jobs.filter((j) => j.customerId === customer!.id && j.id !== order.id).length;
    const warning = others > 0 ? ` ${others === 1 ? 'Another job has' : `${others} other jobs have`} this customer too, and would be left without one.` : '';
    if (!window.confirm(`Delete ${customer!.name} from the customer list?${warning}`)) return;
    update({ customers: customers.filter((c) => c.id !== customer!.id) });
    updateOrder({ customerId: null });
    setEditing(false);
  };

  if (!customer || searching || customer.id === addingId) {
    return (
      <QuickCustomer
        startTyping={startTyping || searching} addingId={addingId} onAdding={setAddingId}
        onPicked={() => setSearching(false)}
        onCancel={searching && !addingId ? () => setSearching(false) : undefined}
      />
    );
  }

  if (editing) {
    return (
      <Card title="Customer" aside={<div className="row"><DeleteButton name={customer.name} onClick={remove} /><Button onClick={() => setEditing(false)}>Done</Button></div>}>
        <div className="form-grid">
          <TextField label="Name" required selectOnMount value={customer.name} onChange={(name) => save({ name })} />
          <TextField label="Phone" value={customer.phone} onChange={(phone) => save({ phone })} />
          <MoreCustomerFields value={detailsOf(customer)} onChange={save} />
        </div>
      </Card>
    );
  }
  return (
    <Card
      title="Customer"
      aside={
        <div className="row">
          <Button aria-label="Edit customer" onClick={() => setEditing(true)}>Edit</Button>
          <Button aria-label="Change customer" onClick={() => { setAddingId(null); setSearching(true); }}>Change</Button>
        </div>
      }
    >
      <p className="customer-card__name">{customer.name}</p>
      <p className="customer-card__detail">{customer.phone || 'No phone number'}</p>
      <p className="customer-card__detail">{customer.address || 'No address yet'}</p>
      <p className="customer-card__detail">{customer.stateCode ? stateName(customer.stateCode) : 'State not known yet'}</p>
      {customer.gstin && <p className="customer-card__detail">GSTIN {customer.gstin}</p>}
    </Card>
  );
}

/** All details for someone new, and earlier customers to pick. The name and phone search them as well. */
function QuickCustomer({ startTyping, addingId, onAdding, onPicked, onCancel }: {
  startTyping: boolean;
  /** The customer being typed in, who is saved from the first letter on. */
  addingId: string | null;
  onAdding: (id: string | null) => void;
  onPicked: () => void;
  onCancel: (() => void) | undefined;
}) {
  const { customers, order, update, updateOrder } = useJob();
  const adding = customers.find((c) => c.id === addingId);
  const [details, setDetails] = useState<CustomerDetails>(() => (adding ? detailsOf(adding) : NO_DETAILS));
  const { name, phone } = details;

  const others = customers.filter((c) => c.id !== addingId);
  const digits = name.replace(/\D/g, '');
  const phoneDigits = phone.replace(/\D/g, '');
  const matches = others.filter((c) =>
    ((name || !phone) && c.name.toLowerCase().includes(name.toLowerCase())) ||
    (digits.length > 2 && c.phone.replace(/\D/g, '').includes(digits)) ||
    // Somebody with this phone number is here already.
    (phoneDigits.length > 5 && c.phone.replace(/\D/g, '').includes(phoneDigits)));

  const type = (changes: Partial<CustomerDetails>) => {
    const next = { ...details, ...changes };
    setDetails(next);
    if (!next.name) {
      // Nobody to save without a name.
      if (adding) {
        update({ customers: others });
        updateOrder({ customerId: null });
        onAdding(null);
      }
    } else if (adding) {
      update({ customers: updateRecord(customers, adding.id, next) });
    } else {
      const added: Customer = { ...newRecord(), ...next };
      update({ customers: [added, ...customers] });
      updateOrder({ customerId: added.id });
      onAdding(added.id);
    }
  };
  const pick = (customer: Customer) => {
    // The one used last goes first.
    update({ customers: [{ ...customer, updatedAt: new Date().toISOString() }, ...others.filter((c) => c.id !== customer.id)] });
    updateOrder({ customerId: customer.id });
    onAdding(null);
    onPicked();
  };

  return (
    <Card title="Customer" aside={onCancel && <Button onClick={onCancel}>Cancel</Button>}>
      <div className="customer-card__quick">
        <TextField label="Name" hint="Type a new name, or search" selectOnMount={startTyping} value={name} onChange={(next) => type({ name: next })} />
        <TextField label="Phone" value={phone} onChange={(next) => type({ phone: next })} />
      </div>
      {matches.length > 0 && (
        <>
          <h3 className="customer-card__heading">{name || phone ? 'Or pick' : 'Recent customers'}</h3>
          <ul className="customer-card__matches">
            {matches.slice(0, MATCHES_SHOWN).map((c) => (
              <li key={c.id}>
                <button type="button" className="customer-card__match" aria-current={c.id === order.customerId || undefined} onClick={() => pick(c)}>
                  <span>{c.name}</span>
                  <span className="customer-card__detail">{c.phone}</span>
                </button>
              </li>
            ))}
          </ul>
          {matches.length > MATCHES_SHOWN && (
            <p className="customer-card__detail">{matches.length - MATCHES_SHOWN} more. Type a name or phone number to find them.</p>
          )}
        </>
      )}
      <div className="customer-card__quick customer-card__more">
        <MoreCustomerFields value={details} onChange={type} />
      </div>
      <p className="customer-card__detail">Only the name is needed now. The rest can wait for the bill.</p>
    </Card>
  );
}
