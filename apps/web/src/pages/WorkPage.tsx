import {
  attentionFor, indianDate, isFinished, nextStage, STAGES, type Attention, type Stage, type WorkChoice, type WorkJob,
} from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { DataTable, type Column } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';
import { Notice } from '../components/Notice';
import { PageHeader } from '../components/PageHeader';
import { Tabs } from '../components/Tabs';
import { SearchField } from '../components/SearchField';
import { longDate } from '../format';
import { goTo, usePagePart } from '../routes';
import { api, messageOf } from '../state/api';
import { useSession } from '../state/SessionContext';
import { useAction } from '../state/useAction';
import './WorkPage.css';
import { STAGE_NAMES } from './work/stages';
import { WorkDialog } from './work/WorkDialog';

const FINISHED: Column[] = [{ label: 'Job' }, { label: 'Customer', size: 'wide' }, { label: 'State' }, { label: 'Actions', hideLabel: true }];
const FINISHED_SHOWN = 100;

const listed = (names: string[]) => new Intl.ListFormat('en', { type: 'disjunction' }).format(names);
const dayCount = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
const ATTENTION_TEXTS: Record<Attention['kind'], (days: number) => string> = {
  late: (days) => `${dayCount(days)} late`,
  soon: (days) => (days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${dayCount(days)}`),
  followUp: (days) => `No answer for ${dayCount(days)}`,
};

/** Every job of the business and how far it is. Jobs move on by themselves with a quotation, a bill, a payment or 'Mark as cut'. */
export function WorkPage() {
  const [jobs, setJobs] = useState<WorkJob[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const { toldStages } = useSession();
  const { busy, error, run } = useAction();
  const showsFinished = usePagePart() === 'finished';

  // Also when someone comes back to this window, as others change it too.
  useEffect(() => {
    const load = () => void api<WorkJob[]>('GET', '/work').then((list) => { setJobs(list); setFailed(null); }, (e) => setFailed(messageOf(e)));
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, []);

  const save = async (job: WorkJob, changes: Partial<WorkChoice> & { quiet?: boolean }) => {
    const saved = await api<WorkJob>('PUT', `/work/${job.id}`, { stage: job.stage, dueOn: job.dueOn, note: job.note, ...changes });
    setJobs((list) => list!.map((j) => (j.id === saved.id ? saved : j)));
  };

  const today = indianDate(new Date());
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = (jobs ?? []).filter((j) => words.every((word) => `${j.number} ${j.customerName} ${j.customerPhone} ${j.note}`.toLowerCase().includes(word)));
  const [current, finished] = [matching.filter((j) => !isFinished(j)), matching.filter(isFinished)];
  const waiting = current.filter((j) => attentionFor(j, today)).length;
  const opened = jobs?.find((j) => j.id === openId);

  return (
    <>
      <PageHeader title="Work" description={`How far every job is, and what was promised. Jobs move on by themselves with a quotation, a bill, a payment or when they are cut.${toldStages?.length ? ` The customer hears on WhatsApp when a job is ${listed(toldStages.map((s) => STAGE_NAMES[s].toLowerCase()))}.` : ''}`} />
      {(failed || error) && <Notice tone="error">{failed ?? error}.</Notice>}
      {!jobs && !failed && <p role="status">Loading…</p>}
      {jobs?.length === 0 && <EmptyState title="No jobs yet">Every job you make is shown here.</EmptyState>}
      {jobs && jobs.length > 0 && (
        <Tabs
          label="Which jobs" selected={showsFinished ? 'finished' : 'current'} onSelect={(id) => goTo('work', id)}
          tabs={[{ id: 'current', label: 'Current', note: String(current.length) }, { id: 'finished', label: 'Finished', note: String(finished.length) }]}
        >
          <div className="stack">
            <div className="work__tools no-print">
              <SearchField hint="Job, customer, phone or note" value={search} onChange={setSearch} />
              {!showsFinished && <p role="status">{waiting === 0 ? 'Nothing is late or waiting.' : `${waiting} ${waiting === 1 ? 'job needs' : 'jobs need'} your attention.`}</p>}
            </div>
            {showsFinished ? <Finished jobs={finished} onOpen={setOpenId} /> : (
              <div className="work__board">
                {STAGES.filter((stage) => !isFinished({ stage })).map((stage) => (
                  <Column
                    key={stage} stage={stage} jobs={sorted(current.filter((j) => j.stage === stage))} today={today} busy={busy}
                    onOpen={setOpenId} onNext={(job, next) => void run(() => save(job, { stage: next }))}
                  />
                ))}
              </div>
            )}
          </div>
        </Tabs>
      )}
      {opened && <WorkDialog key={opened.id} job={opened} onSave={(changes) => save(opened, changes)} onClose={() => setOpenId(null)} />}
    </>
  );
}

/** What was promised first comes first. Then those without a date, the one changed last first. */
const sorted = (jobs: WorkJob[]) => [...jobs].sort((a, b) => (a.dueOn ?? '9').localeCompare(b.dueOn ?? '9'));

function Column({ stage, jobs, today, busy, onOpen, onNext }: {
  stage: Stage; jobs: WorkJob[]; today: string; busy: boolean; onOpen: (id: string) => void; onNext: (job: WorkJob, next: Stage) => void;
}) {
  // A quotation is made in the job itself, so nobody has to say that there is one.
  const next = stage === 'enquiry' ? 'confirmed' : nextStage(stage)!;
  return (
    <section className={`work__column work__column--${stage}`} aria-label={STAGE_NAMES[stage]}>
      <h2 className="work__heading">{STAGE_NAMES[stage]} <span className="work__count">{jobs.length}</span></h2>
      {jobs.length === 0 && <p className="work__empty">None</p>}
      <ul className="work__list">
        {jobs.map((job) => {
          const attention = attentionFor(job, today);
          return (
            <li key={job.id} className="work__job">
              <button type="button" className="work__open" onClick={() => onOpen(job.id)}>
                <span className="work__number">{job.number}</span>
                <span className="work__customer">{job.customerName || 'No customer yet'}</span>
                {attention ? <Badge tone={attention.kind === 'late' ? 'error' : 'warning'}>{ATTENTION_TEXTS[attention.kind](attention.days)}</Badge>
                  : job.dueOn && <span className="work__detail">Due {longDate(job.dueOn, 'short')}</span>}
                {job.notTold && <Badge tone="warning">Customer not told</Badge>}
                {job.note && <span className="work__detail">{job.note}</span>}
              </button>
              <button type="button" className="work__next" disabled={busy} aria-label={`Mark ${job.number} as ${STAGE_NAMES[next].toLowerCase()}`} onClick={() => onNext(job, next)}>
                {STAGE_NAMES[next]} →
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Finished({ jobs, onOpen }: { jobs: WorkJob[]; onOpen: (id: string) => void }) {
  if (jobs.length === 0) return <EmptyState title="Nothing here">Delivered jobs, and those that were not ordered.</EmptyState>;
  return (
    <Card>
      <DataTable caption="Finished jobs" columns={FINISHED} lined>
        {jobs.slice(0, FINISHED_SHOWN).map((job) => (
          <tr key={job.id}>
            <td>{job.number}</td>
            <td>{job.customerName}</td>
            <td><Badge tone={job.stage === 'delivered' ? 'success' : 'neutral'}>{STAGE_NAMES[job.stage]}</Badge></td>
            <td className="data-table__cell--numeric"><Button aria-label={`Change ${job.number}`} onClick={() => onOpen(job.id)}>Change</Button></td>
          </tr>
        ))}
      </DataTable>
      {jobs.length > FINISHED_SHOWN && <p>{jobs.length - FINISHED_SHOWN} more. Use Find to see them.</p>}
    </Card>
  );
}
