import type { Company, Paise } from './types';

/** Messages to customers, for WhatsApp. They can be changed before they are sent. */

/** The phone number the way WhatsApp wants it: '098220 12345' gives '919822012345'. null if it can't be one. */
export function whatsAppNumber(phone: string): string | null {
  // Of two numbers, such as '98220 12345 / 98220 54321', the first
  const first = phone.split(/[/,;]/)[0]!.trim();
  const digits = first.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10) return /^[6-9]/.test(digits) ? `91${digits}` : null;
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  // From another country, only if it was written like that
  return /^(\+|00)/.test(first) && !digits.startsWith('91') && digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/** Opens WhatsApp with this message. Without a number, it asks whom to send it to. */
export const whatsAppLink = (phone: string, text: string) =>
  `https://wa.me/${whatsAppNumber(phone) ?? ''}?text=${encodeURIComponent(text)}`;

const money = (paise: Paise) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const rupeesText = money;
/** Such as 'SFQ/26-27/0003 (revision 2)' */
export const documentTitle = ({ number, revision }: { number: string; revision: number }) => (revision > 1 ? `${number} (revision ${revision})` : number);
/** 'paid in full', or what is still to be paid */
export const billMoneyText = (total: Paise, paid: Paise) => (paid >= total ? 'paid in full' : `${money(total - paid)} is still to be paid`);
const write = (name: string, company: Pick<Company, 'name'>, ...lines: (string | false)[]) =>
  [`Hello${name ? ` ${name}` : ''},`, ...lines.filter(Boolean), '', company.name].join('\n');
const howToPay = ({ upiId }: Pick<Company, 'upiId'>) => (upiId.trim() ? `You can pay by UPI to ${upiId.trim()}.` : false);

export const quotationMessage = (name: string, number: string, total: Paise, company: Company) =>
  write(name, company, `Here is our quotation ${number}: ${money(total)}, with GST.`, 'Please tell us if you want any change, or if we can start.');
export const billMessage = (name: string, number: string, total: Paise, balance: Paise, company: Company) =>
  balance > 0
    ? write(name, company, `Here is your bill ${number} for ${money(total)}. ${balance < total ? `${money(balance)} is still to be paid.` : ''}`.trim(), howToPay(company))
    : write(name, company, `Here is your bill ${number} for ${money(total)}. It is paid in full. Thank you!`);
export const reminderMessage = (name: string, number: string, balance: Paise, company: Company) =>
  write(name, company, `A small reminder: ${money(balance)} is still to be paid on bill ${number}.`, howToPay(company), 'If you paid already, please ignore this.');
export const followUpMessage = (name: string, company: Company) =>
  write(name, company, 'Did you have time to look at our quotation? We are happy to change it or answer your questions.');
export const readyMessage = (name: string, company: Company) =>
  write(name, company, 'Your furniture is ready. When may we deliver it?');

/** 'name@bank', as on a UPI app */
export const isUpiId = (text: string) => /^[a-z0-9._-]{2,256}@[a-z][a-z0-9]{1,63}$/i.test(text.trim());

/** What a UPI QR code says. The customer's app then shows the name and the amount. */
export const upiLink = ({ upiId, name, amount, note }: { upiId: string; name: string; amount: Paise; note: string }) =>
  `upi://pay?${Object.entries({ pa: upiId.trim(), pn: name, am: (amount / 100).toFixed(2), cu: 'INR', tn: note.replace(/[^A-Za-z0-9 -]/g, '-').slice(0, 50) })
    .map(([key, value]) => `${key}=${encodeURIComponent(value).replace(/%40/g, '@')}`).join('&')}`;
