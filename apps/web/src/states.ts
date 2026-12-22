import { GST_STATES } from '@squarefoot/core';

/** For a select field. */
export const STATE_OPTIONS = GST_STATES.map(({ code, name }) => ({ value: code, label: `${name} (${code})` }));

/** 27 gives 'Maharashtra (27)'. */
export const stateName = (code: string) => STATE_OPTIONS.find((s) => s.value === code)?.label ?? code;
