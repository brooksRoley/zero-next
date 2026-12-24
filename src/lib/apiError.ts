type ResLike = { status(code: number): { json(body: unknown): unknown } };

/**
 * Send a generic error to the client and keep the detail server-side.
 * CLAUDE.md (Security & privacy): "Errors don't leak internals."
 */
export function sendApiError(
  res: ResLike,
  status: number,
  err: unknown,
  label: string,
  publicMessage = "Something went wrong. Please try again."
): void {
  console.error(`[${label}]`, err);
  res.status(status).json({ error: publicMessage });
}
