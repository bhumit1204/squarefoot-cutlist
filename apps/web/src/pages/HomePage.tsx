import { attentionFor, daysBetween, indianDate, isFinished, isLow, STAGES, type JobMoney, type Stock, type WorkJob } from '@squarefoot/core';
import { Avatar } from '../components/Avatar';
import { Badge } from '../components/Badge';
import { Button, LinkButton } from '../components/Button';
import { Card } from '../components/Card';
import { LineIcon, type LineIconName } from '../components/LineIcon';
import { Notice } from '../components/Notice';
import { OpenJobButton } from '../components/OpenJobButton';
import { PageHeader } from '../components/PageHeader';
import { SetupNotice } from '../components/SetupNotice';
import { dateAndTime, wholeRupees } from '../format';
import { goTo, JOB_PAGES, pageLink, useCanOpen } from '../routes';
import { useJob } from '../state/JobContext';
import { useSession } from '../state/SessionContext';
import { useAction } from '../state/useAction';
import { useNewJob } from '../state/useNewJob';
import { useOverview } from '../state/useOverview';
import { useMoney } from '../state/usePayments';
import { SalesPanel } from './home/SalesPanel';
import { salesByMonth } from './home/salesByMonth';
import './HomePage.css';
import { STAGE_NAMES } from './work/stages';

/** A bill that isn't paid for this long is worth a reminder. */
const REMIND_DAYS = 15;
const TASKS_SHOWN = 6;
const JOBS_SHOWN = 6;

const greeting = () => {
  const hour = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }));
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
};
const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;

interface Task {
  key: string;
  icon: LineIconName;
  isUrgent: boolean;
  title: string;
  detail: string;
  href: string;
}

/** What somebody should look at today, the most pressing first. */
function tasksOf(today: string, work: WorkJob[], money: JobMoney[], stock: Stock | null, seesStock: boolean): Task[] {
  const tasks: Task[] = [];
  for (const job of work) {
    const attention = attentionFor(job, today);
    if (!attention) continue;
    const { kind, days: n } = attention;
    tasks.push({
      key: job.id, icon: kind === 'followUp' ? 'bill' : 'board', isUrgent: kind === 'late', href: pageLink('work'),
      title: [job.number, job.customerName].filter(Boolean).join(', '),
      detail: kind === 'late' ? `${days(n)} late` : kind === 'followUp' ? `No answer to the quotation for ${days(n)}` : n === 0 ? 'Promised for today' : `Promised in ${days(n)}`,
    });
  }
  for (const { jobId, customerName, balance, bill } of money) {
    const age = bill && balance > 0 ? daysBetween(bill.date, today) : 0;
    if (age >= REMIND_DAYS) tasks.push({ key: `due ${jobId}`, icon: 'rupee', isUrgent: false, title: `${customerName} owes ${wholeRupees(balance)}`, detail: `Bill ${bill!.number}, ${days(age)} old`, href: pageLink('billing', 'dues') });
  }
  for (const sheet of stock?.sheets.filter(isLow) ?? []) {
    tasks.push({
      key: `stock ${sheet.materialId}`, icon: 'box', isUrgent: sheet.sheets <= 0, title: sheet.name, detail: sheet.sheets <= 0 ? 'None left' : `Only ${sheet.sheets} ${sheet.sheets === 1 ? 'sheet' : 'sheets'} left`,
      href: seesStock ? pageLink('stock') : pageLink('sheets'),
    });
  }
  return tasks.sort((a, b) => Number(b.isUrgent) - Number(a.isUrgent));
}

/** The day at a glance. Everyone only sees the parts their work needs. */
export function HomePage() {
  const { user, isOwner, can } = useSession();
  const { jobs, openJob } = useJob();
  const canOpen = useCanOpen();
  const newJob = useNewJob();
  const { overview, error } = useOverview();
  const { money, error: moneyError } = useMoney(can('payments'));
  const { busy, error: openError, run } = useAction();
  const today = indianDate(new Date());

  const jobPage = JOB_PAGES.find((page) => canOpen(page.id));
  const current = overview?.work?.filter((job) => !isFinished(job)) ?? [];
  const tasks = overview ? tasksOf(today, overview.work ?? [], can('payments') ? (money?.jobs ?? []) : [], overview.stock, can('stock')) : null;
  const dues = (money?.jobs ?? []).filter((j) => j.balance > 0);
  const problem = error ?? moneyError ?? openError;
  const seesWork = canOpen('work');
  const sales = salesByMonth(money?.documents ?? [], today);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        description={new Date(`${today}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}
        actions={jobPage && <>
          <OpenJobButton />
          {can('jobs') && <Button variant="primary" onClick={() => { newJob(); goTo('job'); }}><LineIcon name="plus" />New job</Button>}
        </>}
      />
      <SetupNotice />
      {problem && <Notice tone="error">{problem}.</Notice>}
      {isOwner && sales.some((month) => month.bills > 0) && <SalesPanel months={sales} />}

      {seesWork && overview && (
        <Card title="Work in hand" aside={<a className="home__more" href={pageLink('work')}>Open the board</a>}>
          <ul className="home__stages">
            {STAGES.filter((stage) => !isFinished({ stage })).map((stage) => (
              <li key={stage} className={`home__stage home__stage--${stage}`}>
                <a className="home__stage-link" href={pageLink('work')}>
                  <strong className="home__count">{current.filter((job) => job.stage === stage).length}</strong>
                  {STAGE_NAMES[stage]}
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="home__columns">
        <Card
          title="Needs attention"
          aside={can('payments') && dues.length > 0 && (
            <a className="home__more" href={pageLink('billing', 'dues')}>{wholeRupees(dues.reduce((sum, j) => sum + j.balance, 0))} still to come in</a>
          )}
        >
          {!tasks ? !problem && <p role="status">Loading…</p> : tasks.length === 0 ? <p className="home__calm">Nothing is late, waiting or running out.</p> : (
            <ul className="home__list">
              {tasks.slice(0, TASKS_SHOWN).map((task) => (
                <li key={task.key}>
                  <a className="home__row" href={task.href}>
                    <span className={`home__icon${task.isUrgent ? ' home__icon--urgent' : ''}`}><LineIcon name={task.icon} /></span>
                    <span className="home__text"><strong>{task.title}</strong><span className="home__detail">{task.detail}</span></span>
                  </a>
                </li>
              ))}
              {tasks.length > TASKS_SHOWN && <li className="home__rest">And {tasks.length - TASKS_SHOWN} more</li>}
            </ul>
          )}
        </Card>
        {jobPage && (
          <Card title="Last worked on">
            {jobs.length === 0 ? <p className="home__calm">Your jobs are listed here once you make one.</p> : (
              <ul className="home__list">
                {jobs.slice(0, JOBS_SHOWN).map((job) => {
                  const stage = overview?.work?.find((w) => w.id === job.id)?.stage;
                  return (
                    <li key={job.id}>
                      <button type="button" className="home__row" disabled={busy} onClick={() => void run(async () => { await openJob(job.id); goTo(jobPage.id); })}>
                        <Avatar name={job.customerName} />
                        <span className="home__text">
                          <strong>{job.customerName || 'No customer yet'}</strong>
                          <span className="home__detail">{job.number}, {dateAndTime(job.updatedAt)}</span>
                        </span>
                        {stage && <Badge>{STAGE_NAMES[stage]}</Badge>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}
      </div>
      {!jobPage && !seesWork && canOpen('stock') && <div><LinkButton href={pageLink('stock')}>Open stock</LinkButton></div>}
    </>
  );
}
