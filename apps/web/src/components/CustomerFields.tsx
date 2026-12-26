import { gstinProblem, type Customer } from '@squarefoot/core';
import { STATE_OPTIONS } from '../states';
import { useSettings } from '../state/SettingsContext';
import { SelectField } from './SelectField';
import { TextField } from './TextField';

export type CustomerDetails = Required<Pick<Customer, 'name' | 'phone' | 'address' | 'stateCode' | 'gstin'>>;
export const NO_DETAILS: CustomerDetails = { name: '', phone: '', address: '', stateCode: '', gstin: '' };
export const detailsOf = ({ name, phone, address, stateCode, gstin = '' }: Customer): CustomerDetails => ({ name, phone, address, stateCode, gstin });

/** What is wrong with the GSTIN, if one was typed. */
export const gstinError = ({ gstin, stateCode }: CustomerDetails) => (gstin ? gstinProblem(gstin, stateCode || undefined) : null);

interface Props {
  value: CustomerDetails;
  onChange: (changes: Partial<CustomerDetails>) => void;
}

/** State, GSTIN and address. The name and phone stand before them, where they are typed first. */
export function MoreCustomerFields({ value, onChange }: Props) {
  const homeState = useSettings().settings.company.stateCode;
  const { stateCode, gstin, address } = value;
  // A complete GSTIN begins with the state.
  const changeGstin = (next: string) =>
    onChange(!stateCode && !gstinProblem(next) ? { gstin: next, stateCode: next.slice(0, 2) } : { gstin: next });
  return (
    <>
      <SelectField
        label="State" hint={(stateCode || homeState) === homeState ? 'Same state: CGST and SGST' : 'Other state: IGST'}
        options={stateCode ? STATE_OPTIONS : [{ value: '', label: 'Not known yet' }, ...STATE_OPTIONS]}
        value={stateCode} onChange={(next) => onChange({ stateCode: next })}
      />
      <TextField label="GSTIN" hint="Only for a business" capitals value={gstin} onChange={changeGstin} error={gstinError(value)} />
      <TextField label="Address" rows={3} value={address} onChange={(next) => onChange({ address: next })} />
    </>
  );
}
