import type { APIRoute } from "astro";

import { BetterAuthSessionReader } from "../better-auth/BetterAuthSessionReader";

export function withAuthenticatedSession(
  sessionReader: BetterAuthSessionReader,
  handler: APIRoute,
  /** Orígenes públicos de la aplicación que también valen cuando un proxy o túnel reescribe `request.url`. */
  trustedOrigins: readonly string[] = []
): APIRoute {
  return async (context) => {
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(context.request.method);
    const user = await sessionReader.getSession(context.request.headers, {
      forceDatabase: isMutation,
    });
    if (!user) {
      return new Response(
        JSON.stringify({ error: "Autenticación requerida" }),
        {
          status: 401,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        }
      );
    }

    if (isMutation) {
      const origin = context.request.headers.get("Origin");
      const expectedOrigin = new URL(context.request.url).origin;
      if (origin === null || (origin !== expectedOrigin && !trustedOrigins.includes(origin))) {
        return new Response(JSON.stringify({ error: "Origen no permitido" }), {
          status: 403,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      }
    }

    context.locals.currentUser = user;
    context.locals.currentUserId = user.id;
    const response = await handler(context);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "private, no-store");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
}
