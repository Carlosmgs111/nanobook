import { defineMiddleware } from "astro:middleware";

import { rejectCrossOriginBrowserMutation } from "./shared/server/http/BrowserMutationOriginGuard";
import { appendServerTiming } from "./shared/server/http/ServerTiming";

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.url.pathname.startsWith("/api/auth/")) {
    return measureApplication(next);
  }

  const configuredOrigin = process.env.BETTER_AUTH_URL;
  const trustedOrigin = configuredOrigin
    ? new URL(configuredOrigin).origin
    : context.url.origin;
  // Un túnel de desarrollo reenvía la petición a localhost y el servidor ve ese origen:
  // el del propio servidor también vale, pero solo si es de loopback.
  const trustedOrigins =
    trustedOrigin !== context.url.origin && isLoopbackOrigin(context.url)
      ? [trustedOrigin, context.url.origin]
      : [trustedOrigin];
  const rejection = rejectCrossOriginBrowserMutation(
    context.request,
    trustedOrigins,
  );

  return rejection ?? measureApplication(next);
});

function isLoopbackOrigin(url: URL): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
}

async function measureApplication(next: () => Promise<Response>): Promise<Response> {
  const startedAt = performance.now();
  const response = await next();
  response.headers.set(
    "Server-Timing",
    appendServerTiming(response.headers.get("Server-Timing"), {
      "app-total": performance.now() - startedAt,
    }),
  );
  return response;
}
