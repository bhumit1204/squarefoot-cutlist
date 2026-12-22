import type { BaseRecord } from '@squarefoot/core';
import { useState } from 'react';
import { newRecord, updateRecord } from '../../state/records';

/** Add, change and remove for one list in the settings. */
export function useListEditor<T extends BaseRecord & { name: string }>(
  items: T[],
  save: (items: T[]) => void,
) {
  // The new row's name is selected, ready to type over.
  const [addedId, setAddedId] = useState<string | null>(null);

  return {
    addedId,
    add: (fields: Omit<T, keyof BaseRecord>) => {
      const item = { ...newRecord(), ...fields } as T;
      setAddedId(item.id);
      save([...items, item]);
    },
    change: (id: string, changes: Partial<T>) => save(updateRecord(items, id, changes)),
    remove: (item: T) => {
      if (window.confirm(`Delete ${item.name}?`)) save(items.filter((i) => i.id !== item.id));
    },
  };
}
