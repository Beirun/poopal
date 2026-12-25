// Runs a Better Auth call and sorts the outcome into what the screens need to say: it worked, there was no
// connection, or the server said no (with its code).
export interface AuthReply {
  data?: unknown
  error?: { message?: string; status?: number; code?: string } | null
}

export type Attempt =
  | { ok: true }
  | { ok: false; offline: true }
  | { ok: false; offline: false; code: string; status: number; message: string }

export async function attempt(run: () => Promise<AuthReply>): Promise<Attempt> {
  let reply: AuthReply
  try {
    reply = await run()
  } catch {
    return { ok: false, offline: true }
  }
  const error = reply.error
  if (!error) return { ok: true }
  // A request that never got an answer has no status.
  if (error.status === undefined || error.status === 0) return { ok: false, offline: true }
  return {
    ok: false,
    offline: false,
    code: error.code ?? '',
    status: error.status,
    message: error.message ?? '',
  }
}

/** The server refused because the password given was not the account's password. */
export const isWrongPassword = (result: Attempt) =>
  !result.ok &&
  !result.offline &&
  (result.code === 'INVALID_PASSWORD' || /invalid password/i.test(result.message))
