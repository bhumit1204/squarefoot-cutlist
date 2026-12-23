/** The server refused, or couldn't be reached. The message can be shown as it is. */
export class ApiError extends Error {
  /** @param status 0 if the server can't be reached */
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function api<T = unknown>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method, headers: { 'Content-Type': 'application/json' }, ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'The computer that runs the app can’t be reached');
  }
  const reply = (await response.json().catch(() => null)) as (T & { error?: string; code?: string }) | null;
  if (response.ok && reply) return reply;
  // Without a reply of its own, it is Vite saying that the server isn't there.
  if (!reply?.error) throw new ApiError(0, 'The computer that runs the app can’t be reached');
  throw new ApiError(response.status, reply.error, reply.code);
}
