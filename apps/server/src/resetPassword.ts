import { randomInt } from 'node:crypto';
import { hashPassword } from './passwords';
import { openDb } from './open';
import { changeUser, findUser, listUsers } from './store';

/** For an owner who forgot the password. For the built-in database, stop the app first. */
const username = (process.argv[2] ?? '').toLowerCase();
const db = await openDb();
const user = await findUser(db, { username });
const users = await listUsers(db);
if (!user) {
  console.log(`Give a login name: pnpm reset-password ${users[0]?.username ?? 'name'}`);
  console.log(`These exist: ${users.map((u) => u.username).join(', ') || 'none yet'}`);
} else {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const password = Array.from({ length: 12 }, () => letters[randomInt(letters.length)]).join('');
  await changeUser(db, user.id, { active: true }, await hashPassword(password));
  console.log(`New password for ${user.name}: ${password}\nLog in with it, then change it under My company.`);
}
await db.close();
