import {
  STAGE_UPDATES, TEMPLATES, TOLD_STAGES, whatsAppNumber, type MessageOptions, type MessagesInfo, type SentMessage, type Template, type ToldStage,
} from '@squarefoot/core';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { EmptyState } from '../../components/EmptyState';
import { MessageState } from '../../components/MessageState';
import { Notice } from '../../components/Notice';
import { Switch } from '../../components/Switch';
import { TextField } from '../../components/TextField';
import { dateAndTime } from '../../format';
import { pageLink } from '../../routes';
import { api, messageOf } from '../../state/api';
import { useSession } from '../../state/SessionContext';
import { useAction } from '../../state/useAction';
import { STAGE_NAMES } from '../work/stages';
import './WhatsAppTab.css';

/** What goes out on WhatsApp by itself, and what became of it. */
export function WhatsAppTab() {
  const [info, setInfo] = useState<MessagesInfo | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(() => api<MessagesInfo>('GET', '/messages').then(setInfo, (e) => setFailed(messageOf(e))), []);
  useEffect(() => void load(), [load]);
  if (failed) return <Notice tone="error">{failed}.</Notice>;
  if (!info) return <p role="status">Loading…</p>;
  return (
    <>
      {!info.on && (
        <Notice tone="warning">
          WhatsApp isn’t connected yet, so nothing goes out by itself. The README says how to connect it, under WhatsApp. Until then, Send still opens WhatsApp with the message written.
        </Notice>
      )}
      <OptionsCard info={info} onChanged={load} />
      <TemplatesCard />
      {info.on && <ArrivalCard verifyToken={info.verifyToken} />}
      <MessagesCard info={info} onChanged={load} />
    </>
  );
}

function OptionsCard({ info, onChanged }: { info: MessagesInfo; onChanged: () => Promise<void> }) {
  const { setToldStages } = useSession();
  const [phone, setPhone] = useState(info.options.ownerPhone);
  const [test, setTest] = useState<SentMessage | null>(null);
  const { busy, error, run } = useAction();
  const { stages, stockAlerts, ownerPhone } = info.options;
  const save = (changes: Partial<MessageOptions>) => run(async () => {
    const options = { ...info.options, ...changes };
    await api('PUT', '/messages/options', options);
    if (info.on) setToldStages(options.stages);
    await onChanged();
  });
  const toggle = (stage: ToldStage, on: boolean) => save({ stages: on ? [...stages, stage] : stages.filter((s) => s !== stage) });
  const isNumber = whatsAppNumber(phone) !== null;

  return (
    <>
      <Card title="To customers, at every stage" description="Goes out when a job reaches the stage on the Work screen, by hand or by itself. Each stage is told once. A quotation is sent with its PDF from its own page.">
        <div className="whatsapp__stages">
          {TOLD_STAGES.map((stage) => (
            <div key={stage}>
              <Switch label={STAGE_NAMES[stage]} checked={stages.includes(stage)} onChange={(on) => void toggle(stage, on)} />
              <p className="whatsapp__text">“{STAGE_UPDATES[stage]}”</p>
            </div>
          ))}
        </div>
      </Card>
      <Card title="To you, when stock is low" description="One message when a board or sunmica falls below your number, and again only after it was filled up.">
        <div className="stack">
          <p>Set the numbers on the <a href={pageLink('stock')}>Stock screen</a>. Hardware and edge band aren’t counted in stock, so there are no alerts for them.</p>
          <div className="form-grid">
            <TextField
              label="Your WhatsApp number" hint="Not the number that the app sends from" value={phone} onChange={setPhone}
              error={phone && !isNumber ? 'Enter a mobile number, such as 98220 12345.' : null}
            />
          </div>
          <Switch label="Tell me about low stock" checked={stockAlerts} onChange={(on) => void save({ stockAlerts: on, ownerPhone: phone })} />
          <div className="row">
            {phone !== ownerPhone && <Button variant="primary" disabled={busy || (!isNumber && (stockAlerts || phone !== ''))} onClick={() => void save({ ownerPhone: phone })}>Save the number</Button>}
            {info.on && whatsAppNumber(ownerPhone) && phone === ownerPhone && (
              <Button disabled={busy} onClick={() => void run(async () => { setTest(await api<SentMessage>('POST', '/messages/test', {})); await onChanged(); })}>Send me a test</Button>
            )}
            {test && !busy && test.status !== 'failed' && <span role="status">Sent. Look at your phone.</span>}
          </div>
          {(error || test?.error) && <Notice tone="error">{error ?? test?.error}.</Notice>}
        </div>
      </Card>
    </>
  );
}

const TEMPLATE_COLUMNS: Column[] = [{ label: 'Name' }, { label: 'Text', size: 'wide' }, { label: 'Actions', hideLabel: true }];

/** Meta only sends texts it has approved. They are typed in there once. */
function TemplatesCard() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (template: Template) => void navigator.clipboard?.writeText(template.text).then(() => setCopied(template.name), () => {});
  return (
    <Card title="Texts for Meta to approve" description="Make these four in WhatsApp Manager, under Message templates, with exactly these names and texts. Choose the category Utility and the language English.">
      <DataTable caption="Texts for Meta to approve" columns={TEMPLATE_COLUMNS} lined>
        {Object.values(TEMPLATES).map((template: Template) => (
          <tr key={template.name}>
            <td><strong className="whatsapp__name">{template.name}</strong><br />{template.use}</td>
            <td>
              {template.hasPdf && <p className="whatsapp__text">Header: Media, Document. Any PDF will do as the example.</p>}
              <p>{template.text}</p>
              <p className="whatsapp__text">Examples: {template.samples.map((sample, i) => `{{${i + 1}}} ${sample}`).join(', ')}</p>
            </td>
            <td className="data-table__cell--numeric">
              {'clipboard' in navigator && <Button aria-label={`Copy the text of ${template.name}`} onClick={() => copy(template)}>{copied === template.name ? 'Copied' : 'Copy'}</Button>}
            </td>
          </tr>
        ))}
      </DataTable>
    </Card>
  );
}

function ArrivalCard({ verifyToken }: { verifyToken: string | null }) {
  const isOnline = window.location.protocol === 'https:';
  return (
    <Card title="Whether messages arrive" description="Meta can tell the app what arrived and was read, and what customers answer.">
      {!verifyToken ? <p>Not set up, so “Sent” only means that WhatsApp took the message. Add <code>WHATSAPP_APP_SECRET</code>, as the README says.</p>
        : !isOnline ? <p>This works only when the app is on the internet, such as on Vercel. Meta can’t reach a computer in the office.</p> : (
          <div className="stack">
            <p>Enter these two at Meta, under WhatsApp, Configuration, and subscribe to “messages” there:</p>
            <p>Callback URL: <code className="whatsapp__name">{window.location.origin}/api/whatsapp</code></p>
            <p>Verify token: <code className="whatsapp__name">{verifyToken}</code></p>
          </div>
        )}
    </Card>
  );
}

const COLUMNS: Column[] = [{ label: 'When' }, { label: 'Whom' }, { label: 'Message', size: 'wide' }];

function MessagesCard({ info: { on, messages, thisMonth }, onChanged }: { info: MessagesInfo; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  const again = (id: string) => run(async () => { await api('POST', `/messages/${id}/again`, {}); await onChanged(); });
  return (
    <Card title="Messages" description={`${thisMonth} went out this month. Meta charges for each one, and shows the amount in WhatsApp Manager. The last 100 are shown.`}>
      {error && <Notice tone="error">{error}.</Notice>}
      {messages.length === 0 ? <EmptyState title="No messages yet">What the app sends is listed here, and what customers answer.</EmptyState> : (
        <DataTable caption="WhatsApp messages" columns={COLUMNS} lined>
          {messages.map((m) => (
            <tr key={m.id}>
              <td>{dateAndTime(m.at)}<br /><MessageState status={m.status} /></td>
              <td>{m.name}<br />{m.phone}</td>
              <td>
                {m.text}
                {m.error && <p className="whatsapp__error">{m.error}.</p>}
                {on && m.kind === 'stage' && m.status === 'failed' && (
                  <p><Button disabled={busy} aria-label={`Try again: ${m.name}, ${m.jobNumber}`} onClick={() => void again(m.id)}>Try again</Button></p>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      )}
    </Card>
  );
}
