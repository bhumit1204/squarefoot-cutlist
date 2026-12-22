import type { BaseRecord } from '@squarefoot/core';

/**
 * A random UUID (version 4). crypto.randomUUID would be shorter, but browsers block it on
 * plain http, such as when a tablet opens the demo from a laptop on the same Wi-Fi.
 */
function uuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

export function newRecord(): BaseRecord {
  const now = new Date().toISOString();
  return { id: uuid(), createdAt: now, updatedAt: now };
}

/** Changes one record in a list and marks it as updated. */
export function updateRecord<T extends BaseRecord>(list: T[], id: string, changes: Partial<T>): T[] {
  return list.map((item) =>
    item.id === id ? { ...item, ...changes, updatedAt: new Date().toISOString() } : item,
  );
}
