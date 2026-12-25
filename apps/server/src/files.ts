import { AwsClient } from 'aws4fetch';

/** A private place for the PDFs of bills and the daily backups. */
export interface FileStore {
  put: (key: string, file: Uint8Array, type: string) => Promise<void>;
  /** Also fine if there is no such file. */
  remove: (key: string) => Promise<void>;
}

const NAMES = ['R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const;
const PATIENCE_MS = 20_000;

/** Cloudflare R2. null if it isn't set up, and then everything is only in the database. */
export function openFiles(env: Record<string, string | undefined>): FileStore | null {
  const [account, bucket, accessKeyId, secretAccessKey] = NAMES.map((name) => env[name]?.trim());
  if (!account || !bucket || !accessKeyId || !secretAccessKey) {
    const missing = NAMES.filter((name) => !env[name]?.trim());
    if (missing.length < NAMES.length) console.error(`PDFs of bills and backups aren’t stored in Cloudflare R2, as ${missing.join(', ')} is missing.`);
    return null;
  }
  const client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto', retries: 1 });
  // R2_ENDPOINT is only for tests, and for buckets with a jurisdiction.
  const base = env.R2_ENDPOINT?.trim() || `https://${account}.r2.cloudflarestorage.com`;
  const send = async (method: string, key: string, more: RequestInit = {}) => {
    const response = await client.fetch(`${base}/${bucket}/${key}`, { ...more, method, signal: AbortSignal.timeout(PATIENCE_MS) });
    if (!response.ok) throw new Error(`Cloudflare R2 answered ${response.status}`);
  };
  return {
    put: (key, file, type) => send('PUT', key, { body: file as Uint8Array<ArrayBuffer>, headers: { 'Content-Type': type } }),
    remove: (key) => send('DELETE', key),
  };
}
