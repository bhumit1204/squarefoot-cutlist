import { indianDate } from '@squarefoot/core';
import { useCallback, useEffect, useState } from 'react';
import { Button, LinkButton } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable } from '../../components/DataTable';
import { Notice } from '../../components/Notice';
import { longDate } from '../../format';
import { api } from '../../state/api';
import { useAction } from '../../state/useAction';
import './CareCards.css';

interface Care {
  backups: boolean;
  lastBackup: string | null;
  notify: boolean;
  errors: { text: string; place: string; count: number; lastAt: string }[];
}
const DAY_MS = 24 * 60 * 60 * 1000;
/** One night can be missed without a warning. */
const isOld = (day: string) => day < indianDate(new Date(Date.now() - 2 * DAY_MS));

/** Whether everything is kept safe, and what went wrong in the app itself. */
export function CareCards() {
  const [care, setCare] = useState<Care | null>(null);
  const [isSent, setIsSent] = useState(false);
  const backup = useAction();
  const reports = useAction();
  const load = useCallback(async () => setCare(await api<Care>('GET', '/care')), []);
  useEffect(() => void load().catch(() => {}), [load]);

  const last = care?.lastBackup;
  return (
    <>
      <Card title="Backup" description="One file with everything: jobs, bills, customers, products and users. Keep one on a pen drive now and then, in a safe place.">
        <div className="stack">
          {care?.backups && (last && !isOld(last)
            ? <p>A copy goes to Cloudflare R2 every day. The last one is of {longDate(last)}.</p>
            : <Notice tone="warning">{last ? `The last copy in Cloudflare R2 is of ${longDate(last)}, but there should be one every day.` : 'There is no copy in Cloudflare R2 yet.'}</Notice>)}
          {care && !care.backups && <p>Copies on the internet aren’t set up. The README says how to add them.</p>}
          <div className="row">
            <LinkButton variant="secondary" href="/api/backup" download>Download a backup</LinkButton>
            {care?.backups && (
              <Button disabled={backup.busy} onClick={() => void backup.run(async () => { await api('POST', '/files/backup', {}); await load(); })}>
                Make a copy in Cloudflare now
              </Button>
            )}
          </div>
          {backup.error && <Notice tone="error">{backup.error}.</Notice>}
        </div>
      </Card>
      {care && (
        <Card title="Errors in the app" description="Kept without names, amounts or anything else about customers.">
          <div className="stack">
            <p>
              {care.notify ? 'Whoever looks after the app gets a message about a new one.' : 'Nobody gets a message about these yet. The README says how to set that up.'}
              {care.errors.length === 0 && ' There are none.'}
            </p>
            {care.errors.length > 0 && (
              <DataTable caption="Errors in the app" columns={[{ label: 'Error', size: 'wide' }, { label: 'Where' }, { label: 'Times', numeric: true }, { label: 'Last' }]} lined>
                {care.errors.map((e) => (
                  <tr key={e.place + e.text}>
                    <td><pre className="care__error">{e.text}</pre></td>
                    <td>{e.place}</td>
                    <td className="data-table__cell--numeric">{e.count}</td>
                    <td>{longDate(indianDate(new Date(e.lastAt)), 'short')}</td>
                  </tr>
                ))}
              </DataTable>
            )}
            <div className="row">
              {care.errors.length > 0 && (
                <Button disabled={reports.busy} onClick={() => void reports.run(async () => { await api('DELETE', '/care/errors'); await load(); })}>Clear the list</Button>
              )}
              {care.notify && (
                <Button disabled={reports.busy} onClick={() => void reports.run(async () => { await api('POST', '/care/test', {}); setIsSent(true); })}>Send a test message</Button>
              )}
              {isSent && !reports.error && <span role="status">Sent.</span>}
            </div>
            {reports.error && <Notice tone="error">{reports.error}.</Notice>}
          </div>
        </Card>
      )}
    </>
  );
}
