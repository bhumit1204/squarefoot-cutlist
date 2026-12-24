import { useState } from 'react';
import { api } from '../state/api';
import { useSession } from '../state/SessionContext';
import { useAction } from '../state/useAction';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { LoginField } from './LoginField';
import { Notice } from './Notice';

/** For the person who is logged in: a new password, or logging out. */
export function AccountDialog({ onClose }: { onClose: () => void }) {
  const { user, isOwner, logOut } = useSession();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();
  const change = () => run(async () => {
    await api('POST', '/password', { current, password });
    setCurrent('');
    setPassword('');
    setDone(true);
  });

  return (
    <Dialog
      title={user.name} description={isOwner ? `Login name ${user.username}, owner` : `User ID ${user.username}, staff`} onClose={onClose}
      actions={<><Button onClick={() => void run(logOut)}>Log out</Button><Button onClick={onClose}>Close</Button></>}
    >
      <h3>Change password</h3>
      <div className="form-grid">
        <LoginField label="Current password" kind="current-password" value={current} onChange={setCurrent} />
        <LoginField label="New password" hint="At least 8 characters" kind="new-password" value={password} onChange={setPassword} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {done && !password && <p role="status">Your password is changed. Other computers are logged out.</p>}
      <div><Button disabled={busy || !current || !password} onClick={change}>Change password</Button></div>
    </Dialog>
  );
}
