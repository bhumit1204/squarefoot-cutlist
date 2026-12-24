import { useState } from 'react';
import { Button } from '../../components/Button';
import { LoginField } from '../../components/LoginField';
import { Notice } from '../../components/Notice';
import { api } from '../../state/api';
import { useAction } from '../../state/useAction';
import { WelcomeFrame } from './WelcomeFrame';

/** @param username only this user can log in, as their changes are still waiting to be saved */
export function LoginPage({ username, reason, onDone }: { username?: string; reason?: string; onDone: () => void }) {
  const [name, setName] = useState(username ?? '');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();

  return (
    <WelcomeFrame title="Log in">
      {reason && <Notice tone="warning">{reason}</Notice>}
      <form
        className="stack"
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await api('POST', '/login', { username: name, password });
            onDone();
          });
        }}
      >
        {username
          ? <p>User ID: <strong>{username}</strong></p>
          : <LoginField label="User ID" hint="Such as SFI-4827. The owner uses their login name" kind="username" autoFocus value={name} onChange={setName} />}
        <LoginField label="Password" kind="current-password" autoFocus={Boolean(username)} value={password} onChange={setPassword} />
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" variant="primary" disabled={busy || !name || !password}>{busy ? 'Logging in…' : 'Log in'}</Button>
      </form>
      {!username && <p className="field__hint">Forgot your password? The owner can give you a new one.</p>}
    </WelcomeFrame>
  );
}
