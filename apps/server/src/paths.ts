import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../../..');

/** Where everything is kept. Set SQUAREFOOT_DATA to use another folder. */
export const DATA_FOLDER = resolve(process.env.SQUAREFOOT_DATA ?? join(ROOT, 'data'));
export const WEB_FOLDER = join(ROOT, 'apps/web/dist');

export function dbFile(): string {
  mkdirSync(DATA_FOLDER, { recursive: true });
  return join(DATA_FOLDER, 'squarefoot.db');
}
