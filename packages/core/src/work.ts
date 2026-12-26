import { daysBetween } from './payments';

/** How far a job is, from the first call to the delivery. 'lost' is for a customer who said no. */
export const STAGES = ['enquiry', 'quoted', 'confirmed', 'making', 'ready', 'delivered', 'lost'] as const;
export type Stage = (typeof STAGES)[number];

/** What the app knows by itself. */
export interface WorkFacts {
  /** The date of the last quotation. null if there is none. */
  quotedOn: string | null;
  /** It has a valid bill, or money was received. */
  isOrdered: boolean;
  isCut: boolean;
}

/** What someone chose for a job. */
export interface WorkChoice {
  stage: Stage;
  /** Promised to the customer, as '2026-12-23'. null if nothing was. */
  dueOn: string | null;
  note: string;
}

export interface WorkJob extends WorkChoice, WorkFacts {
  id: string;
  number: string;
  customerName: string;
  /** Only for those who may see it. */
  customerPhone: string;
  products: number;
  /** The last message about how far it is didn't reach the customer. */
  notTold: boolean;
}

/** The stage a job has reached without anybody choosing one. */
export const reachedStage = ({ quotedOn, isOrdered, isCut }: WorkFacts): Stage =>
  isCut ? 'making' : isOrdered ? 'confirmed' : quotedOn ? 'quoted' : 'enquiry';

/** The chosen stage, unless the job is further by now. Then nobody has to move it. */
export function stageOf(chosen: Stage | undefined, facts: WorkFacts): Stage {
  const reached = reachedStage(facts);
  return chosen && STAGES.indexOf(chosen) > STAGES.indexOf(reached) ? chosen : reached;
}

/** The one after it. null at the end. */
export const nextStage = (stage: Stage): Stage | null =>
  stage === 'delivered' || stage === 'lost' ? null : STAGES[STAGES.indexOf(stage) + 1]!;

export const isFinished = ({ stage }: Pick<WorkJob, 'stage'>) => stage === 'delivered' || stage === 'lost';

/** From this many days before the date */
const SOON_DAYS = 3;
/** A quotation without an answer for this long */
const FOLLOW_UP_DAYS = 3;

export type Attention = { kind: 'late' | 'soon' | 'followUp'; days: number };

/** Why someone should look at this job today. null if they needn't. */
export function attentionFor(job: Pick<WorkJob, 'stage' | 'dueOn' | 'quotedOn'>, today: string): Attention | null {
  if (isFinished(job)) return null;
  if (job.dueOn) {
    const left = daysBetween(today, job.dueOn);
    if (left < 0) return { kind: 'late', days: -left };
    if (left <= SOON_DAYS) return { kind: 'soon', days: left };
  }
  if (job.stage === 'quoted' && job.quotedOn) {
    const days = daysBetween(job.quotedOn, today);
    if (days >= FOLLOW_UP_DAYS) return { kind: 'followUp', days };
  }
  return null;
}
