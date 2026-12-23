import { financialYear, formatNumber, goLiveProblems, gstinProblem, indianDate, type Company } from '@squarefoot/core';
import { Badge } from '../../components/Badge';
import { Button, LinkButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { NumberField } from '../../components/NumberField';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { useSettings } from '../../state/SettingsContext';
import { STATE_OPTIONS } from '../../states';
import './DetailsTab.css';

const PREFIX = /^[A-Z0-9-]{1,5}$/;
const prefixProblem = (prefix: string) => (PREFIX.test(prefix) ? null : '1 to 5 capital letters or digits');

export function DetailsTab() {
  const { settings, update } = useSettings();
  const { company } = settings;
  const change = (changes: Partial<Company>) => update({ company: { ...company, ...changes } });

  const year = financialYear(indianDate(new Date()));
  const start = company.billStart.year === year ? company.billStart.number : 1;
  const gstin = company.gstin ? gstinProblem(company.gstin, company.stateCode) : null;

  return (
    <>
      <RealBillsCard company={company} onChange={change} />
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
      <Card title="Backup" description="A copy of everything is made on this app’s computer every day, and the last 30 are kept. Now and then, also keep one on a pen drive.">
        <LinkButton variant="secondary" href="/api/backup" download>Download a backup</LinkButton>
      </Card>
    </>
  );
}

/** Demo or real bills. Real ones only once everything a tax invoice needs is filled in. */
function RealBillsCard({ company, onChange }: { company: Company; onChange: (changes: Partial<Company>) => void }) {
  if (!company.demo) {
    return (
      <Card title="Real bills are on" description="Bills are tax invoices with numbers of their own." aside={<Badge tone="success">On</Badge>}>
        <Button onClick={() => window.confirm('Go back to demo bills? Your real bills stay saved.') && onChange({ demo: true })}>Back to demo</Button>
      </Card>
    );
  }
  const missing = goLiveProblems(company);
  const goLive = () => {
    if (window.confirm('Start making real tax invoices? Check first that all rates in Setup are your own, and not the samples.')) onChange({ demo: false });
  };
  return (
    <Card title="Demo bills" description="Everything is marked DEMO for now. Real bills get a number series of their own, so trying things out leaves no gaps." aside={<Badge tone="warning">Demo</Badge>}>
      {missing.length > 0 && (
        <div className="details__missing">
          <p>Before you can start with real bills:</p>
          <ul>{missing.map((problem) => <li key={problem}>{problem}</li>)}</ul>
        </div>
      )}
      <Button disabled={missing.length > 0} onClick={goLive}>Start making real bills</Button>
    </Card>
  );
}
