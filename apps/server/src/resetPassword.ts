import { randomInt } from 'node:crypto';
import { openDb } from './db';
import { hashPassword } from './passwords';
import { dbFile } from './paths';
import { changeUser, findUser, listUsers } from './store';

/** For an owner who forgot the password. Run it on the computer that runs the app. */
const username = process.argv[2] ?? '';
const db = openDb(dbFile());
const user = findUser(db, { username });
if (!user) {
  console.log(`Give a login name: pnpm reset-password ${listUsers(db)[0]?.username ?? 'name'}`);
  console.log(`These exist: ${listUsers(db).map((u) => u.username).join(', ') || 'none yet'}`);
} else {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const password = Array.from({ length: 12 }, () => letters[randomInt(letters.length)]).join('');
  changeUser(db, user.id, { active: true }, await hashPassword(password));
  console.log(`New password for ${user.name}: ${password}\nLog in with it, then change it under My company.`);
}
db.close();
