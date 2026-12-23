import { useState } from 'react';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { LoginField } from '../../components/LoginField';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { api } from '../../state/api';
import { loadOldData } from '../../state/storage';
import { useAction } from '../../state/useAction';
import { WelcomeFrame } from './WelcomeFrame';

/** The very first start: makes the owner. */
export function SetupPage({ canSetUp, onDone }: { canSetUp: boolean; onDone: () => void }) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [old] = useState(loadOldData);
  const [bringOld, setBringOld] = useState(true);
  const { busy, error, run } = useAction();

  if (!canSetUp) {
    return (
      <WelcomeFrame title="Not set up yet">
        <p>First open the app on the computer that runs it, and make the owner’s login there. Then this computer can log in as well.</p>
        <Button variant="primary" onClick={onDone}>Try again</Button>
      </WelcomeFrame>
    );
  }
  return (
    <WelcomeFrame title="Welcome">
      <p>Make the owner’s login. The owner sees everything, and can add staff later.</p>
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await api('POST', '/setup', { name, username, password, ...(old && bringOld && { data: old }) });
            onDone();
          });
        }}
      >
        <TextField label="Your name" hint="Shown on the bills you make" selectOnMount value={name} onChange={setName} />
        <LoginField label="Login name" hint="Small letters and digits, such as owner" kind="username" value={username} onChange={setUsername} />
        <LoginField label="Password" hint="At least 8 characters" kind="new-password" value={password} onChange={setPassword} />
        {old && <Checkbox label="Bring along the jobs, customers and Setup from this browser" checked={bringOld} onChange={setBringOld} />}
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" variant="primary" disabled={busy || !name || !username || !password}>{busy ? 'One moment…' : 'Start'}</Button>
      </form>
    </WelcomeFrame>
  );
}
