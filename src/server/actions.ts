import "server-only";
import { fail, type ActionResult } from "@/lib/utils";
import { requireOnboardedUser, type SessionContext } from "./auth/session";
import { UserFacingError } from "./errors";
import { logger } from "./logger";

/**
 * Wraps every authenticated Server Action: re-checks the session on the server,
 * turns UserFacingErrors into friendly results, and hides everything else.
 */
export async function authedAction<T>(
  name: string,
  fn: (session: SessionContext) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const session = await requireOnboardedUser();
  try {
    return await fn(session);
  } catch (err) {
    if (err instanceof UserFacingError) return fail(err.message, err.fieldErrors);
    // Next.js uses thrown errors for redirect()/notFound(); let those through.
    if (err && typeof err === "object" && "digest" in err) throw err;
    logger.error({ err, action: name }, "action failed");
    return fail("Something went wrong on our side. Please try again.");
  }
}

export function fieldErrorsOf(issues: Array<{ path: PropertyKey[]; message: string }>) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0])] ??= i.message;
  return out;
}

/** Reads an optional uploaded file from FormData. */
export async function fileFromForm(form: FormData, key: string): Promise<{ buffer: Buffer; name: string } | null> {
  const f = form.get(key);
  if (!f || typeof f === "string" || f.size === 0) return null;
  if (f.size > 5 * 1024 * 1024) throw new UserFacingError("Files must be 5MB or smaller.");
  return { buffer: Buffer.from(await f.arrayBuffer()), name: f.name };
}
