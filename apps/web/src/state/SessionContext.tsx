import { can, JOB_RIGHTS, type Order, type Right, type SessionInfo, type StartData, type ToldStage, type User } from '@squarefoot/core';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { LoginPage } from '../pages/login/LoginPage';
import { SetupPage } from '../pages/login/SetupPage';
import { WelcomeFrame } from '../pages/login/WelcomeFrame';
import { api, messageOf } from './api';
import { saveQueue, useSaveState } from './saveQueue';
import { loadScreen } from './storage';

export interface OpenJob {
  order: Order;
  version: number;
}
export interface StartState extends StartData {
  /** The job that was open last, or else the newest. null if there are no jobs. */
  job: OpenJob | null;
}

interface Session {
  user: User;
  isOwner: boolean;
  /** Whether they have at least one of these rights. The server checks it as well. */
  can: (...anyOf: Right[]) => boolean;
  logOut: () => Promise<void>;
  /** The stages that customers hear about by themselves. null if WhatsApp isn't connected. */
  toldStages: ToldStage[] | null;
  setToldStages: (stages: ToldStage[]) => void;
}
const SessionContext = createContext<Session | null>(null);

type State =
  | { status: 'loading' }
  | { status: 'failed'; message: string }
  | { status: 'login' }
  | { status: 'setup'; canSetUp: boolean }
  | { status: 'ready'; start: StartState };

async function loadStart(): Promise<StartState> {
  const start = await api<StartData>('GET', '/start');
  // Those who only record payments see the names of jobs, but can't open them.
  if (!can(start.user, ...JOB_RIGHTS)) return { ...start, job: null };
  const { jobId } = loadScreen();
  const id = start.jobs.find((j) => j.id === jobId)?.id ?? start.jobs[0]?.id;
  return { ...start, job: id ? await api<OpenJob>('GET', `/jobs/${id}`) : null };
}

/** Shows the app only to someone who is logged in, with everything it needs loaded. */
export function SessionGate({ children }: { children: (start: StartState) => ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [toldStages, setToldStages] = useState<ToldStage[] | null>(null);
  const { status: saving } = useSaveState();

  const load = useCallback(async () => {
    try {
      const { user, needsSetup, canSetUp } = await api<SessionInfo>('GET', '/session');
      if (needsSetup) return setState({ status: 'setup', canSetUp });
      if (!user) return setState({ status: 'login' });
      const start = await loadStart();
      setToldStages(start.whatsApp?.stages ?? null);
      setState({ status: 'ready', start });
    } catch (error) {
      setState({ status: 'failed', message: messageOf(error) });
    }
  }, []);
  useEffect(() => void load(), [load]);

  // Asks before the window is closed with changes that aren't saved yet.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!saveQueue.isIdle) event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const user = state.status === 'ready' ? state.start.user : null;
  const session = useMemo<Session | null>(
    () => user && {
      toldStages, setToldStages, user, isOwner: user.role === 'owner', can: (...anyOf) => can(user, ...anyOf),
      logOut: async () => {
        if (!(await saveQueue.flush()) && !window.confirm('Some changes aren’t saved yet. Log out and lose them?')) return;
        await api('POST', '/logout', {});
        // Nothing of this user stays on the screen or in memory.
        saveQueue.stop();
        window.location.reload();
      },
    },
    [user, toldStages],
  );

  switch (state.status) {
    case 'loading': return <WelcomeFrame title="Opening…" plain><p role="status">Loading your jobs.</p></WelcomeFrame>;
    case 'failed':
      return (
        <WelcomeFrame title="No connection" plain>
          <p role="alert">{state.message}. Check the internet connection. In the office, also check that SquareFoot is running.</p>
          <Button variant="primary" onClick={() => { setState({ status: 'loading' }); void load(); }}>Try again</Button>
        </WelcomeFrame>
      );
    case 'setup': return <SetupPage canSetUp={state.canSetUp} onDone={load} />;
    case 'login': return <LoginPage onDone={load} />;
    case 'ready':
      return (
        <SessionContext value={session}>
          {/* The app stays behind it, so that changes that wait to be saved aren't lost */}
          <div hidden={saving === 'login'}>{children(state.start)}</div>
          {saving === 'login' && (
            <LoginPage
              username={state.start.user.username} reason="You were logged out. Log in again to save your last changes."
              onDone={() => void saveQueue.flush()}
            />
          )}
        </SessionContext>
      );
  }
}

export function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession needs a SessionGate');
  return session;
}
