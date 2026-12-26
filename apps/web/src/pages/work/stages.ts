import type { Stage } from '@squarefoot/core';

export const STAGE_NAMES: Record<Stage, string> = {
  enquiry: 'Enquiry', quoted: 'Quoted', confirmed: 'Confirmed', making: 'Being made', ready: 'Ready', delivered: 'Delivered', lost: 'Not ordered',
};
