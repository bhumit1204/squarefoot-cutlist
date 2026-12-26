import type { SentMessage } from '@squarefoot/core';
import { Badge } from './Badge';

const STATES = {
  sending: ['neutral', 'On its way'], sent: ['neutral', 'Sent'], delivered: ['success', 'Arrived'], read: ['success', 'Read'], failed: ['error', 'Not sent'], received: ['neutral', 'Reply'],
} as const;

/** How far a WhatsApp message got. */
export function MessageState({ status }: Pick<SentMessage, 'status'>) {
  const [tone, text] = STATES[status];
  return <Badge tone={tone}>{text}</Badge>;
}
