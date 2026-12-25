import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Where the installed app gets its pages and data: from an address, or null for this computer only. */
export interface Place {
  address: string | null;
}

/** null if it wasn't chosen yet. */
export function readPlace(file: string): Place | null {
  try {
    const { address } = JSON.parse(readFileSync(file, 'utf8')) as Place;
    return address === null || typeof address === 'string' ? { address } : null;
  } catch {
    return null;
  }
}

export function savePlace(file: string, place: Place): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(place));
}

/** In the office itself, where the server has no certificate. */
const IN_OFFICE = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[^.]+|[^.]+\.local)$/;

/** 'app.example.in/#/job' gives 'https://app.example.in'. Throws a message for the user. */
export function toOrigin(typed: string): string {
  const text = typed.trim();
  let url: URL;
  try {
    const host = new URL(`http://${text.replace(/^\w+:\/\//, '')}`).hostname;
    url = new URL(/^\w+:\/\//.test(text) ? text : `${IN_OFFICE.test(host) ? 'http' : 'https'}://${text}`);
  } catch {
    throw new Error('This isn’t an address. It looks like app.example.in');
  }
  if (url.protocol === 'https:' || (url.protocol === 'http:' && IN_OFFICE.test(url.hostname))) return url.origin;
  throw new Error('The address must begin with https://, or passwords could be read on the way');
}
