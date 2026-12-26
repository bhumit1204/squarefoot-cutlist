import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { TEMPLATE_LANGUAGE, TEMPLATES, type TemplateId } from '@squarefoot/core';

/** Meta's own service, the WhatsApp Cloud API. Its versions work for about two years. */
const ADDRESS = 'https://graph.facebook.com/v23.0';
const PATIENCE_MS = 10_000;
const FILE_PATIENCE_MS = 20_000;

export interface OutMessage {
  /** Digits only, with the country in front */
  to: string;
  template: TemplateId;
  values: string[];
  pdf?: { name: string; file: Uint8Array };
}
export interface WhatsApp {
  /** Gives the id of the message. Throws a `WhatsAppError` with a text that can be shown. */
  send: (message: OutMessage) => Promise<string>;
  /** Typed in at Meta, so that it knows the app expects to hear from it. null without the app secret. */
  verifyToken: string | null;
  /** Whether Meta sent this, and not somebody else. */
  isFromMeta: (body: string, signature: string) => boolean;
}
export class WhatsAppError extends Error {}

/** What Meta's error numbers mean for the office. */
export function errorText(code: number | undefined, template?: TemplateId): string {
  switch (code) {
    case 190: case 0: return 'The WhatsApp token isn’t valid any more. Make a new one';
    case 3: case 10: case 200: return 'The WhatsApp token may not send messages. Make one with that permission';
    case 100: case 33: return 'WhatsApp doesn’t know the phone number ID, or the token may not use it';
    case 131026: return 'This number can’t be reached on WhatsApp';
    case 131030: return 'Meta’s test number only sends to numbers that are listed there';
    case 131042: return 'WhatsApp needs a payment method. Add one in Meta’s Business settings';
    case 131047: return 'The customer hasn’t written in the last 24 hours';
    case 131049: case 131050: case 130403: return 'The customer doesn’t want messages, or got too many';
    case 130429: case 131048: case 131056: case 80007: return 'Too many messages for now. Try again later';
    case 132001: case 132015: case 132016:
      return `Meta hasn’t approved the text ${template ? `“${TEMPLATES[template].name}” ` : ''}in English, or has paused it`;
    case 132000: case 132005: case 132012: case 132018:
      return `The text ${template ? `“${TEMPLATES[template].name}” ` : ''}at Meta isn’t the same as in My company`;
    case 131053: return 'WhatsApp didn’t take the PDF';
    default: return `WhatsApp didn’t take it${code === undefined ? '' : ` (error ${code})`}`;
  }
}

/** null unless both the token and the phone number ID are there. */
export function openWhatsApp(env: Record<string, string | undefined>): WhatsApp | null {
  const [token, phoneId, secret] = [env.WHATSAPP_TOKEN, env.WHATSAPP_PHONE_ID, env.WHATSAPP_APP_SECRET].map((value) => value?.trim());
  if (!token || !phoneId) return null;
  // Another address is only for tests, and for a newer version.
  const base = `${env.WHATSAPP_ENDPOINT?.trim() || ADDRESS}/${phoneId}`;

  const post = async (path: string, body: string | FormData, patience: number, template: TemplateId): Promise<Record<string, unknown>> => {
    let response: Response;
    try {
      response = await fetch(`${base}/${path}`, {
        method: 'POST', body, signal: AbortSignal.timeout(patience),
        headers: { Authorization: `Bearer ${token}`, ...(typeof body === 'string' && { 'Content-Type': 'application/json' }) },
      });
    } catch (error) {
      throw new WhatsAppError((error as Error).name === 'TimeoutError' ? 'WhatsApp didn’t answer in time, so it may have been sent or not' : 'WhatsApp can’t be reached');
    }
    const reply = (await response.json().catch(() => ({}))) as { error?: { code?: number } } & Record<string, unknown>;
    if (!response.ok) throw new WhatsAppError(errorText(reply.error?.code, template));
    return reply;
  };

  return {
    async send({ to, template, values, pdf }) {
      const components: object[] = [{ type: 'body', parameters: values.map((text) => ({ type: 'text', text })) }];
      if (pdf) {
        const form = new FormData();
        form.set('messaging_product', 'whatsapp');
        form.set('type', 'application/pdf');
        form.set('file', new Blob([pdf.file as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), pdf.name);
        const { id } = await post('media', form, FILE_PATIENCE_MS, template);
        components.unshift({ type: 'header', parameters: [{ type: 'document', document: { id, filename: pdf.name } }] });
      }
      const reply = await post('messages', JSON.stringify({
        messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template',
        template: { name: TEMPLATES[template].name, language: { code: TEMPLATE_LANGUAGE }, components },
      }), PATIENCE_MS, template);
      const id = (reply.messages as { id?: string }[] | undefined)?.[0]?.id;
      if (!id) throw new WhatsAppError('WhatsApp gave an answer that the app doesn’t know');
      return id;
    },
    verifyToken: secret ? createHash('sha256').update(`callback ${secret}`).digest('hex').slice(0, 32) : null,
    isFromMeta(body, signature) {
      if (!secret) return false;
      const right = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`);
      const given = Buffer.from(signature);
      return given.length === right.length && timingSafeEqual(given, right);
    },
  };
}
