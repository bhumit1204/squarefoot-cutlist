import type { Role, User } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { Dialog } from '../../components/Dialog';
import { LoginField } from '../../components/LoginField';
import { Notice } from '../../components/Notice';
import { SelectField } from '../../components/SelectField';
import { TextField } from '../../components/TextField';
import { api, messageOf } from '../../state/api';
import { useSession } from '../../state/SessionContext';
import { useAction } from '../../state/useAction';

const COLUMNS: Column[] = [
  { label: 'Name', size: 'wide' },
  { label: 'Login name' },
  { label: 'Role' },
  { label: 'Status' },
  { label: 'Actions', hideLabel: true },
];
const ROLES: { value: Role; label: string }[] = [
  { value: 'staff', label: 'Staff: jobs and bills, without costs' },
  { value: 'owner', label: 'Owner: everything' },
];

export function UsersTab() {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<User | 'new' | null>(null);

  const load = () => api<User[]>('GET', '/users').then(setUsers, (e) => setError(messageOf(e)));
  useEffect(() => void load(), []);

  return (
    <Card
      title="Users" description="Give everyone a login of their own, so that you can see who made what."
      aside={<Button variant="primary" onClick={() => setOpen('new')}>Add user</Button>}
    >
      {error && <Notice tone="error">{error}.</Notice>}
      <DataTable caption="Users" columns={COLUMNS} lined>
        {users.map((user) => (
          <tr key={user.id}>
            <td>{user.name}</td>
            <td>{user.username}</td>
            <td>{user.role === 'owner' ? 'Owner' : 'Staff'}</td>
            <td>{user.active ? <Badge tone="success">Can log in</Badge> : <Badge>Switched off</Badge>}</td>
            <td className="data-table__cell--numeric"><Button aria-label={`Change ${user.name}`} onClick={() => setOpen(user)}>Change</Button></td>
          </tr>
        ))}
      </DataTable>
      {open && <UserDialog user={open === 'new' ? null : open} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); void load(); }} />}
    </Card>
  );
}

function UserDialog({ user, onSaved, onClose }: { user: User | null; onSaved: () => void; onClose: () => void }) {
  const me = useSession().user;
  const [name, setName] = useState(user?.name ?? '');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<Role>(user?.role ?? 'staff');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const isMe = user?.id === me.id;

  const change = (changes: object) => run(async () => {
    await api('PATCH', `/users/${user!.id}`, changes);
    onSaved();
  });
  const save = () => (user
    ? change({ name, role, ...(password && { password }) })
    : run(async () => {
      await api('POST', '/users', { name, username, role, password });
      onSaved();
    }));

  return (
    <Dialog
      title={user ? user.name : 'Add user'} onClose={onClose}
      description={user ? `Login name ${user.username}` : 'Tell them the login name and password. They can change the password themselves, by clicking their name in the menu.'}
      actions={
        <>
          {user && !isMe && (
            <Button disabled={busy} onClick={() => void change({ active: !user.active })}>{user.active ? 'Switch off login' : 'Switch on login'}</Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !name || (!user && (!username || !password))} onClick={save}>{user ? 'Save' : 'Add user'}</Button>
        </>
      }
    >
      <div className="form-grid">
        <TextField label="Name" hint="Shown on what they make" selectOnMount value={name} onChange={setName} />
        {!user && <LoginField label="Login name" hint="Such as ravi. Without spaces" kind="username" value={username} onChange={setUsername} />}
        {!isMe && <SelectField label="Role" options={ROLES} value={role} onChange={setRole} />}
        <LoginField label={user ? 'New password' : 'Password'} hint={user ? 'Leave it empty to keep the old one' : 'At least 8 characters'} kind="new-password" value={password} onChange={setPassword} />
      </div>
      {error && <Notice tone="error">{error}.</Notice>}
    </Dialog>
  );
}
