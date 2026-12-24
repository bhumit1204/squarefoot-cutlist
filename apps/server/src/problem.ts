/** Something the user can put right. The message is shown to them as it is. */
export class Problem extends Error {
  constructor(readonly status: 400 | 401 | 403 | 404 | 409 | 429 | 502, message: string, readonly code?: string) {
    super(message);
  }
}
