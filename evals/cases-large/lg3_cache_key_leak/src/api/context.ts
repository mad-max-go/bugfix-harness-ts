import type { Ctx } from "../types.ts";

export type Headers = Record<string, string | undefined>;

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthError";
  }
}

/** Build the request context from headers set by the gateway. */
export function contextFrom(headers: Headers): Ctx {
  const tenantId = headers["x-tenant"];
  const userId = headers["x-user"];
  if (!tenantId) throw new AuthError("missing tenant");
  if (!userId) throw new AuthError("missing user");
  return { tenantId, userId };
}
