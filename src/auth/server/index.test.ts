import { describe, expect, it, vi } from "vitest";

const getSession = vi.fn(async () => ({ user: { id: "ana", name: "Ana", email: "ana@nanobook.test" } }));
const handler = vi.fn(async () =>
  Response.json(
    { user: { id: "ana", name: "Ana", email: "ana@nanobook.test" } },
    { headers: { "Set-Cookie": "session=renovada" } },
  ),
);

vi.mock("astro:env/server", () => ({ BETTER_AUTH_URL: "https://nanobook.test" }));
vi.mock("./infrastructure/better-auth/BetterAuth", () => ({ createBetterAuth: () => ({ api: { getSession }, handler }) }));
vi.mock("./infrastructure/better-auth/McpOAuthConfig", () => ({ getMcpResource: () => "https://nanobook.test/mcp" }));
vi.mock("./infrastructure/http/AuthController", () => ({ createAuthController: () => async () => new Response() }));

const { AuthServerModule } = await import("./index");
const request = () => new Request("https://nanobook.test/n/finanzas");

describe("AuthServerModule", () => {
  it("reads the session once per request: the first read forwards the renewal cookies", async () => {
    handler.mockClear();
    const auth = AuthServerModule.create();
    const page = request();
    const headers = new Headers();

    const first = await auth.getSession(page, headers);
    const again = await auth.getSession(page);
    await auth.getSession(request(), new Headers());

    expect(first?.id).toBe("ana");
    expect(again).toBe(first);
    expect(headers.get("Set-Cookie")).toBe("session=renovada");
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it("gives one lazy viewer per request that shares the request's session", async () => {
    handler.mockClear();
    const auth = AuthServerModule.create();
    const page = request();

    const viewer = auth.viewerFor(page);
    expect(auth.viewerFor(page)).toBe(viewer);
    expect(handler).not.toHaveBeenCalled();

    await auth.getSession(page, new Headers());
    expect(await viewer.userId()).toBe("ana");
    expect(handler).toHaveBeenCalledOnce();
    expect(auth.viewerFor(request())).not.toBe(viewer);
  });

  it("reads without touching the response when the viewer asks first", async () => {
    getSession.mockClear();
    handler.mockClear();
    const auth = AuthServerModule.create();

    expect(await auth.viewerFor(request()).userId()).toBe("ana");
    expect(getSession).toHaveBeenCalledOnce();
    expect(handler).not.toHaveBeenCalled();
  });
});
