import type { User } from '@squarefoot/core';
import { useEffect, useState } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Card } from '../../components/Card';
import { DataTable, type Column } from '../../components/DataTable';
import { Notice } from '../../components/Notice';
import { api, messageOf } from '../../state/api';
import { rightsText } from './rights';
import { UserDialog } from './UserDialog';

const COLUMNS: Column[] = [
  { label: 'Name', size: 'wide' },
  { label: 'User ID' },
  { label: 'Can do', size: 'wide' },
  { label: 'Status' },
  { label: 'Actions', hideLabel: true },
];

export function UsersTab() {
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<User | 'new' | null>(null);

  const load = () => api<User[]>('GET', '/users').then(setUsers, (e) => setError(messageOf(e)));
  useEffect(() => void load(), []);

  return (
    <Card
      title="Users" description="Give everyone a login of their own, with only the parts they need. Only you can add people here."
      aside={<Button variant="primary" onClick={() => setOpen('new')}>Add user</Button>}
    >
      {error && <Notice tone="error">{error}.</Notice>}
      <DataTable caption="Users" columns={COLUMNS} lined>
        {users.map((user) => (
          <tr key={user.id}>
            <td>{user.name}</td>
            <td>{user.username}</td>
            <td>{user.role === 'owner' ? 'Owner' : rightsText(user)}</td>
            <td>{user.active ? <Badge tone="success">Can log in</Badge> : <Badge>Switched off</Badge>}</td>
            <td className="data-table__cell--numeric"><Button aria-label={`Change ${user.name}`} onClick={() => setOpen(user)}>Change</Button></td>
          </tr>
        ))}
      </DataTable>
      {open && <UserDialog user={open === 'new' ? null : open} onClose={() => setOpen(null)} onSaved={() => void load()} />}
    </Card>
  );
}
