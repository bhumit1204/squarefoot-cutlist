import { saveQueue, useSaveState } from '../state/saveQueue';
import { Button } from './Button';
import { Notice } from './Notice';

/** Only there when something isn't saved. */
export function SaveNotice() {
  const state = useSaveState();
  if (state.status === 'offline') {
    return (
      <Notice tone="warning">
        The computer that runs the app can’t be reached. Keep this window open: your changes are saved as soon as it is back.
      </Notice>
    );
  }
  if (state.status !== 'refused') return null;
  const loadLatest = () => {
    saveQueue.stop();
    window.location.reload();
  };
  return state.code === 'changed' ? (
    <Notice tone="error" action={<Button onClick={loadLatest}>Load the latest</Button>}>
      {state.message}. Your last changes here aren’t saved. Load the latest, then make them again.
    </Notice>
  ) : <Notice tone="error">Not saved: {state.message}.</Notice>;
}
