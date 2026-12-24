import { companyProblems, financialYear, formatNumber, gstinProblem, indianDate, type Company } from '@squarefoot/core';
import { LinkButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { Notice } from '../../components/Notice';
import { NumberField } from '../../components/NumberField';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useSettings } from '../../state/SettingsContext';
import { STATE_OPTIONS } from '../../states';
import '../../components/ProblemsNotice.css';
import { BillFilesCard } from './BillFilesCard';

const PREFIX = /^[A-Z0-9-]{1,5}$/;
const prefixProblem = (prefix: string) => (PREFIX.test(prefix) ? null : '1 to 5 capital letters or digits');

export function DetailsTab() {
  const { settings, update } = useSettings();
  const { company } = settings;
  const change = (changes: Partial<Company>) => update({ company: { ...company, ...changes } });

  const year = financialYear(indianDate(new Date()));
  const start = company.billStart.year === year ? company.billStart.number : 1;
  const gstin = company.gstin ? gstinProblem(company.gstin, company.stateCode) : null;

  const missing = companyProblems(company);

  return (
    <>
      {missing.length > 0 && (
        <Notice tone="warning">
          <p>Bills can be made once this is filled in:</p>
          <ul className="problems-notice__list">{missing.map((problem) => <li key={problem}>{problem}</li>)}</ul>
        </Notice>
      )}
      <Card title="Company" description="Printed on every cut list, quotation and bill. Saved as you type.">
        <div className="form-grid">
          <TextField label="Company name" hint="As registered. Next to the signature" required value={company.name} onChange={(name) => change({ name })} />
          <TextField label="GSTIN" error={gstin} value={company.gstin} onChange={(value) => change({ gstin: value.toUpperCase() })} />
          <SelectField label="State" hint="Customers in this state pay CGST and SGST, others IGST" options={STATE_OPTIONS} value={company.stateCode} onChange={(stateCode) => change({ stateCode })} />
          <TextField label="Phone" value={company.phone} onChange={(phone) => change({ phone })} />
          <TextField label="Email" value={company.email} onChange={(email) => change({ email })} />
          <TextField label="Address" rows={3} value={company.address} onChange={(address) => change({ address })} />
        </div>
      </Card>
      <Card title="Bank details" description="Printed under “Pay to”. What you leave empty isn’t printed.">
        <div className="form-grid">
          <TextField label="Bank and branch" value={company.bankName} onChange={(bankName) => change({ bankName })} />
          <TextField label="Account name" value={company.accountName} onChange={(accountName) => change({ accountName })} />
          <TextField label="Account number" value={company.accountNumber} onChange={(accountNumber) => change({ accountNumber })} />
          <TextField label="IFSC" value={company.ifsc} onChange={(ifsc) => change({ ifsc: ifsc.toUpperCase() })} />
          <TextField label="UPI ID" value={company.upiId} onChange={(upiId) => change({ upiId })} />
        </div>
      </Card>
      <Card title="Bills and quotations" description={`Numbers look like ${formatNumber(company.billPrefix, year, start)} and ${formatNumber(company.quotationPrefix, year, 1)}, and start again every April.`}>
        <div className="form-grid">
          <TextField label="Bill numbers start with" error={prefixProblem(company.billPrefix)} value={company.billPrefix} onChange={(value) => change({ billPrefix: value.toUpperCase() })} />
          <TextField label="Quotation numbers start with" error={prefixProblem(company.quotationPrefix)} value={company.quotationPrefix} onChange={(value) => change({ quotationPrefix: value.toUpperCase() })} />
          <NumberField
            label={`First bill number in ${year}`} hint="If you already made bills this year, enter the next number" min={1} max={99_999}
            value={start} onChange={(number) => change({ billStart: { year, number } })}
          />
          <TextField label="HSN code" hint="Ask your accountant. 4, 6 or 8 digits" value={company.hsn} onChange={(hsn) => change({ hsn })} />
          <TextField label="Terms" hint="Printed at the bottom" rows={4} value={company.terms} onChange={(terms) => change({ terms })} />
        </div>
      </Card>
      <BillFilesCard />
      <Card title="Backup" description="One file with everything: jobs, bills, customers, products and users. Keep one on a pen drive now and then, in a safe place.">
        <LinkButton variant="secondary" href="/api/backup" download>Download a backup</LinkButton>
      </Card>
    </>
  );
}
