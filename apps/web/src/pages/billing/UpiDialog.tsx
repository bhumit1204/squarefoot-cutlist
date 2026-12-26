import { upiLink, type Company, type Paise } from '@squarefoot/core';
import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { QrCode } from '../../components/QrCode';
import { wholeRupees } from '../../format';
import './UpiDialog.css';

/** For the customer to scan with any UPI app. The money goes straight to the company. */
export function UpiDialog({ company, billNumber, amount, onClose }: { company: Company; billNumber: string; amount: Paise; onClose: () => void }) {
  return (
    <Dialog
      title={`Pay ${wholeRupees(amount)}`} description="The customer scans this with any UPI app."
      onClose={onClose} actions={<Button onClick={onClose}>Close</Button>}
    >
      <div className="upi">
        <QrCode text={upiLink({ upiId: company.upiId, name: company.name, amount, note: `Bill ${billNumber}` })} label={`UPI code to pay ${wholeRupees(amount)}`} />
        <p className="upi__to">{company.name}<br />{company.upiId}</p>
      </div>
      <p>The app isn’t told when it is paid. Look in your bank or UPI app, and then record the payment.</p>
    </Dialog>
  );
}
