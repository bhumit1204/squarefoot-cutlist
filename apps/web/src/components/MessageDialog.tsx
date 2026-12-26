import { whatsAppLink, whatsAppNumber } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Button, LinkButton } from './Button';
import { Dialog } from './Dialog';
import { Notice } from './Notice';
import { TextField } from './TextField';

interface Props {
  title: string;
  phone: string;
  /** Shown instead of the phone number, for a message that isn't to a customer. */
  to?: string;
  /** What is written already. It can be changed. */
  text: string;
  /** To send along, on devices that can. */
  pdf?: { address: string; name: string };
  onClose: () => void;
}

/** A message for WhatsApp. Nothing is sent before the user presses send in WhatsApp itself. */
export function MessageDialog({ title, phone, to, text: written, pdf, onClose }: Props) {
  const [text, setText] = useState(written);
  const [failed, setFailed] = useState(false);
  const file = useFile(pdf);
  const canShare = file && navigator.canShare?.({ files: [file] });
  const share = () => navigator.share({ files: [file!], text }).then(onClose, (error: Error) => setFailed(error.name !== 'AbortError'));

  return (
    <Dialog
      title={title} onClose={onClose}
      description={to ?? (whatsAppNumber(phone) ? `To ${phone}` : 'WhatsApp asks whom to send it to, as there is no mobile number for this customer.')}
      actions={
        <>
          <Button onClick={onClose}>Close</Button>
          {canShare && <Button onClick={() => void share()}>Share the PDF</Button>}
          <LinkButton href={whatsAppLink(phone, text)} target="_blank" rel="noreferrer">Open WhatsApp</LinkButton>
        </>
      }
    >
      <TextField label="Message" rows={7} value={text} onChange={setText} />
      {pdf && (
        <p>
          WhatsApp opens with the message only. To add the PDF, <a href={pdf.address} download>download it</a> and attach it there
          {canShare ? ', or use Share the PDF.' : '.'}
        </p>
      )}
      {failed && <Notice tone="error">The PDF can’t be shared from here. Download it and attach it instead.</Notice>}
    </Dialog>
  );
}

/** Fetched before the button is pressed, as browsers only share right after a click. */
function useFile(pdf: Props['pdf']): File | null {
  const [file, setFile] = useState<File | null>(null);
  const { address, name } = pdf ?? {};
  useEffect(() => {
    if (!address || !name || !('canShare' in navigator)) return;
    let isCurrent = true;
    fetch(address).then(async (response) => {
      if (!response.ok) return;
      const made = new File([await response.blob()], name, { type: 'application/pdf' });
      if (isCurrent) setFile(made);
    }).catch(() => {});
    return () => {
      isCurrent = false;
    };
  }, [address, name]);
  return file;
}
