import { useState } from 'react';
import { Button } from '../../components/Button';
import { LoginField } from '../../components/LoginField';
import { Notice } from '../../components/Notice';
import { TextField } from '../../components/TextField';
import { goTo } from '../../routes';
import { api } from '../../state/api';
import { useAction } from '../../state/useAction';
import { WelcomeFrame } from './WelcomeFrame';

/** The very first start: makes the owner. */
export function SetupPage({ canSetUp, onDone }: { canSetUp: boolean; onDone: () => void }) {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();

  if (!canSetUp) {
    return (
      <WelcomeFrame title="Not set up yet">
        <p>First make the owner’s login on the computer where the app is installed. Then you can log in here as well.</p>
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
            await api('POST', '/setup', { name, username, password });
            // Straight to the guide, this one time
            goTo('guide');
            onDone();
          });
        }}
      >
        <TextField label="Your name" hint="Shown on the bills you make" selectOnMount value={name} onChange={setName} />
        <LoginField label="Login name" hint="Small letters and digits, such as owner" kind="username" value={username} onChange={setUsername} />
        <LoginField label="Password" hint="At least 8 characters" kind="new-password" value={password} onChange={setPassword} />
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" variant="primary" disabled={busy || !name || !username || !password}>{busy ? 'One moment…' : 'Start'}</Button>
      </form>
    </WelcomeFrame>
  );
}
