import {
  emptyOrder, rememberProducts, type CatalogueItem, type Customer, type JobSummary, type Order, type StartData,
} from '@squarefoot/core';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import { newRecord } from './records';
import { saveQueue } from './saveQueue';
import { useSession, type OpenJob, type StartState } from './SessionContext';
import { useSettings } from './SettingsContext';
import { hasContent, loadScreen, saveScreen, type ScreenData } from './storage';

interface JobData extends Omit<ScreenData, 'jobId'> {
  /** The one used last comes first. */
  customers: Customer[];
  order: Order;
  /** All jobs of the business, newest first. */
  jobs: JobSummary[];
  /** Standard products. */
  catalogue: CatalogueItem[];
}

interface JobStore extends JobData {
  update: (changes: Partial<JobData>) => void;
  /** Changes part of the job and marks it as updated. */
  updateOrder: (changes: Partial<Order>) => void;
  /** Opens a job that was just made here. */
  openOrder: (order: Order) => void;
  /** Opens one of `jobs`. */
  openJob: (id: string) => Promise<void>;
  /** Takes over lists that the server has already. */
  receiveLists: (lists: Pick<JobData, 'customers' | 'jobs' | 'catalogue'>) => void;
  /** The version of the open job on the server. 0 if it isn't saved yet. */
  savedVersion: () => number;
}

const JobContext = createContext<JobStore | null>(null);

/** For a job with nothing in it, there is nothing to save yet. */
const isWorthSaving = (order: Order) => hasContent(order) || order.customerId !== null;

export function JobProvider({ start, children }: { start: StartState; children: ReactNode }) {
  const { user } = useSession();
  const { settings, receive: receiveSettings } = useSettings();
  const [job, setJob] = useState<JobData>(() => {
    const { jobId: _, ...screen } = loadScreen();
    const { customers, jobs, catalogue } = start;
    return { ...screen, customers, jobs, catalogue, order: start.job?.order ?? emptyOrder('JOB-001', settings, newRecord) };
  });
  const { order: raw, customers } = job;

  /** By job id. */
  const versions = useRef(new Map(start.job ? [[start.job.order.id, start.job.version]] : []));
  /** What the server has, or is about to get. */
  const knownOrder = useRef(raw);
  const knownCustomers = useRef(customers);

  useEffect(() => {
    if (raw === knownOrder.current) return;
    knownOrder.current = raw;
    if (!versions.current.has(raw.id) && !isWorthSaving(raw)) return;
    saveQueue.add(`job ${raw.id}`, async () => {
      const saved = await api<{ version: number; number: string }>('PUT', `/jobs/${raw.id}`, { order: raw, version: versions.current.get(raw.id) ?? 0 });
      versions.current.set(raw.id, saved.version);
      setJob((j) => ({
        ...j,
        // Somebody else had taken this number.
        order: j.order.id === raw.id && j.order.number === raw.number && saved.number !== raw.number ? { ...j.order, number: saved.number } : j.order,
        jobs: [
          {
            id: raw.id, number: saved.number, customerId: raw.customerId, products: raw.products.length, updatedAt: new Date().toISOString(), updatedBy: user.name,
            customerName: j.customers.find((c) => c.id === raw.customerId)?.name ?? '',
          },
          ...j.jobs.filter((other) => other.id !== raw.id),
        ],
      }));
    });
  }, [raw, user.name]);

  useEffect(() => {
    const before = new Map(knownCustomers.current.map((c) => [c.id, c]));
    knownCustomers.current = customers;
    for (const customer of customers) {
      if (before.get(customer.id) !== customer) {
        saveQueue.add(`customer ${customer.id}`, () => api('PUT', `/customers/${customer.id}`, customer).then(() => undefined));
      }
      before.delete(customer.id);
    }
    for (const id of before.keys()) saveQueue.add(`customer ${id}`, () => api('DELETE', `/customers/${id}`).then(() => undefined));
  }, [customers]);

  const { remembered, pricing, documentKind } = job;
  useEffect(() => saveScreen({ jobId: raw.id, remembered, pricing, documentKind }), [raw.id, remembered, pricing, documentKind]);

  /** Shows a job as it is on the server. */
  const receive = useCallback(({ order, version }: OpenJob) => {
    versions.current.set(order.id, version);
    knownOrder.current = order;
    setJob((j) => ({ ...j, order, remembered: j.order.id === order.id ? j.remembered : rememberProducts(j.remembered, j.order.products) }));
  }, []);

  // What others changed is fetched when someone comes back to this window.
  const openId = useRef(raw.id);
  openId.current = raw.id;
  useEffect(() => {
    let isBusy = false;
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || isBusy || !saveQueue.isIdle) return;
      isBusy = true;
      try {
        const id = openId.current;
        const [fresh, open] = await Promise.all([
          api<StartData>('GET', '/start'),
          versions.current.has(id) ? api<OpenJob>('GET', `/jobs/${id}`) : null,
        ]);
        // Something may have been typed in the meantime. Then the next time will do.
        if (!saveQueue.isIdle || openId.current !== id) return;
        // The owner changed what they may do, so other screens have to be shown.
        if (`${fresh.user.role} ${fresh.user.rights}` !== `${user.role} ${user.rights}`) return window.location.reload();
        receiveSettings(fresh.settings, fresh.settingsVersion);
        knownCustomers.current = fresh.customers;
        setJob((j) => ({ ...j, customers: fresh.customers, jobs: fresh.jobs, catalogue: fresh.catalogue }));
        if (open && open.version !== versions.current.get(id)) receive(open);
      } catch {
        // Not reachable. Saving reports that when it matters.
      } finally {
        isBusy = false;
      }
    };
    const events = [[window, 'focus'], [document, 'visibilitychange']] as const;
    events.forEach(([target, name]) => target.addEventListener(name, refresh));
    return () => events.forEach(([target, name]) => target.removeEventListener(name, refresh));
  }, [receive, receiveSettings, user]);

  const store = useMemo<JobStore>(
    () => ({
      ...job,
      // The company's details aren't part of a job, so they are always today's.
      order: { ...raw, settingsSnapshot: { ...raw.settingsSnapshot, company: settings.company } },
      update: (changes) => setJob((j) => ({ ...j, ...changes })),
      updateOrder: (changes) =>
        setJob((j) => ({ ...j, order: { ...j.order, ...changes, updatedAt: new Date().toISOString() } })),
      openOrder: (order) => setJob((j) => ({ ...j, order, remembered: rememberProducts(j.remembered, j.order.products) })),
      openJob: async (id) => {
        await saveQueue.flush();
        receive(await api<OpenJob>('GET', `/jobs/${id}`));
      },
      receiveLists: ({ customers: known, jobs, catalogue }) => {
        knownCustomers.current = known;
        setJob((j) => ({ ...j, customers: known, jobs, catalogue }));
      },
      savedVersion: () => versions.current.get(raw.id) ?? 0,
    }),
    [job, raw, settings.company, receive],
  );
  return <JobContext value={store}>{children}</JobContext>;
}

export function useJob(): JobStore {
  const store = useContext(JobContext);
  if (!store) throw new Error('useJob needs a JobProvider');
  return store;
}
