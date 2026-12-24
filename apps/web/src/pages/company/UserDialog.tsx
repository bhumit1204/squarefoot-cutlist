import { RIGHTS, type Right, type Role, type User } from '@squarefoot/core';
import { useState } from 'react';
import { Button } from '../../components/Button';
import { Checkbox } from '../../components/Checkbox';
import { Dialog } from '../../components/Dialog';
import { LoginField } from '../../components/LoginField';
import { Notice } from '../../components/Notice';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { api } from '../../state/api';
import { useSession } from '../../state/SessionContext';
import { useAction } from '../../state/useAction';
import { RIGHT_TEXTS } from './rights';
import './UserDialog.css';

const ROLES: { value: Role; label: string }[] = [
  { value: 'staff', label: 'Staff: only what you tick' },
  { value: 'owner', label: 'Owner: everything' },
];

/** Adds someone, or changes what they can do. */
export function UserDialog({ user, onSaved, onClose }: { user: User | null; onSaved: () => void; onClose: () => void }) {
  const me = useSession().user;
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>(user?.role ?? 'staff');
  const [rights, setRights] = useState<Right[]>(user?.role === 'staff' ? user.rights : []);
  const [password, setPassword] = useState('');
  const [added, setAdded] = useState<User | null>(null);
  const { busy, error, run } = useAction();
  const isMe = user?.id === me.id;
  const isStaff = role === 'staff';

  if (added) return <NewLogin user={added} password={password} onClose={onClose} />;

  const change = (changes: object) => run(async () => {
    await api('PATCH', `/users/${user!.id}`, changes);
    onSaved();
    onClose();
  });
  const remove = () => {
    if (!window.confirm(`Delete ${user!.name}? They can’t log in any more, and this can’t be undone. Their name stays on the jobs and bills they made.`)) return;
    void run(async () => {
      await api('DELETE', `/users/${user!.id}`);
      onSaved();
      onClose();
    });
  };
  const save = () => (user
    ? change({ name, role, ...(isStaff && { rights }), ...(password && { password }) })
    : run(async () => {
      setAdded(await api<User>('POST', '/users', { name, role, password, ...(isStaff ? { rights } : { username }) }));
      onSaved();
    }));
  const isReady = name && (!isStaff || rights.length > 0) && (user || (password && (isStaff || username)));

  return (
    <Dialog
      title={user ? user.name : 'Add user'} onClose={onClose}
      description={user ? `Logs in with ${user.username}` : isStaff ? 'They get a user ID to log in with, which you see next.' : undefined}
      actions={
        <>
          {user && !isMe && <Button variant="danger" disabled={busy} onClick={remove}>Delete</Button>}
          {user && !isMe && (
            <Button disabled={busy} onClick={() => void change({ active: !user.active })}>{user.active ? 'Switch off login' : 'Switch on login'}</Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !isReady} onClick={save}>{user ? 'Save' : 'Add user'}</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextField label="Name" hint="Shown on what they make" selectOnMount value={name} onChange={setName} />
        {!isMe && <SelectField label="Role" options={ROLES} value={role} onChange={setRole} />}
        {!user && !isStaff && <LoginField label="Login name" hint="Such as asha. Without spaces" kind="username" value={username} onChange={setUsername} />}
        <LoginField label={user ? 'New password' : 'Password'} hint={user ? 'Leave it empty to keep the old one' : 'At least 8 characters'} kind="new-password" value={password} onChange={setPassword} />
      </div>
      {isStaff && (
        <fieldset className="user-dialog__rights">
          <legend>What they can do</legend>
          <div className="user-dialog__list">
            {RIGHTS.map((right) => (
              <div key={right}>
                <Checkbox
                  label={RIGHT_TEXTS[right].label} checked={rights.includes(right)}
                  onChange={(checked) => setRights(checked ? [...rights, right] : rights.filter((r) => r !== right))}
                />
                <p className="user-dialog__hint">{RIGHT_TEXTS[right].hint}</p>
              </div>
            ))}
          </div>
        </fieldset>
      )}
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}

/** The password can't be shown again later. */
function NewLogin({ user, password, onClose }: { user: User; password: string; onClose: () => void }) {
  const [shown, setShown] = useState(false);
  return (
    <Dialog
      title={`${user.name} can log in now`} onClose={onClose}
      description="Give them both of these. They can change the password themselves, by clicking their name in the menu."
      actions={<Button variant="primary" onClick={onClose}>Done</Button>}
    >
      <dl className="user-dialog__login">
        <dt>{user.role === 'staff' ? 'User ID' : 'Login name'}</dt><dd>{user.username}</dd>
        <dt>Password</dt>
        <dd>{shown ? password : <Button onClick={() => setShown(true)}>Show password</Button>}</dd>
      </dl>
    </Dialog>
  );
}
