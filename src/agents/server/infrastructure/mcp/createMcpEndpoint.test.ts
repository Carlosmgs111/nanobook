import { createMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { Result } from "../../../../shared/domain/Result";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import { createMcpEndpoint } from "./createMcpEndpoint";
import { McpToolRegistry } from "./McpToolRegistry";

// `requireMcpAuth` verifica el token contra Better Auth; aquí se sustituye por un verificador
// que acepta la cabecera `x-claims` (JSON) como los claims ya validados y rechaza si falta.
const requireMcpAuth = vi.hoisted(() => vi.fn());
vi.mock("@better-auth/mcp", () => ({ requireMcpAuth }));
vi.mock("@modelcontextprotocol/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@modelcontextprotocol/server")>();
  return { ...actual, createMcpHandler: vi.fn(actual.createMcpHandler) };
});

const auth = {} as never;
const resource = "http://localhost:4322/mcp";

function createTools() {
  const tools = new McpToolRegistry({ write: vi.fn() } as never);
  const seen: string[] = [];
  tools.register({
    name: "whoami",
    description: "x",
    scope: AGENT_SCOPES.read,
    input: z.object({}),
    handler: async ({ actor }) => {
      seen.push(actor.actorId);
      return Result.ok(actor.actorId);
    },
  });
  return { tools, seen };
}

function fakeRequireMcpAuth() {
  requireMcpAuth.mockImplementation(
    (_auth: unknown, handler: (request: Request, claims: unknown) => Promise<Response>) =>
      async (request: Request) => {
        const raw = request.headers.get("x-claims");
        if (!raw) return new Response("unauthorized", { status: 401 });
        return handler(request, JSON.parse(raw));
      },
  );
}

function rpc(endpoint: (request: Request) => Promise<Response>, claims: object | undefined, method: string, params = {}) {
  return endpoint(
    new Request(resource, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(claims ? { "x-claims": JSON.stringify(claims) } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
}

const claims = { sub: "owner", client_id: "claude", scope: "nanobooks:read nanobooks:write" };

describe("createMcpEndpoint", () => {
  it("protects the endpoint with the resource and the MCP scopes as challenge", async () => {
    fakeRequireMcpAuth();
    createMcpEndpoint({ auth, resource, tools: createTools().tools });

    expect(requireMcpAuth).toHaveBeenCalledWith(auth, expect.any(Function), {
      resource,
      challengeScopes: ["nanobooks:read", "nanobooks:write"],
    });
  });

  it("rejects a request the authenticator rejects, without mounting tools", async () => {
    fakeRequireMcpAuth();
    const { tools, seen } = createTools();
    const mount = vi.spyOn(tools, "mount");
    const endpoint = createMcpEndpoint({ auth, resource, tools });

    const response = await rpc(endpoint, undefined, "tools/list");

    expect(response.status).toBe(401);
    expect(mount).not.toHaveBeenCalled();
    expect(seen).toEqual([]);
  });

  it("mounts the tools on a fresh server per request with the actor read from the token claims", async () => {
    fakeRequireMcpAuth();
    const { tools, seen } = createTools();
    const mount = vi.spyOn(tools, "mount");
    const endpoint = createMcpEndpoint({ auth, resource, tools });

    const first = await rpc(endpoint, claims, "tools/call", { name: "whoami", arguments: {} });
    const second = await rpc(endpoint, { ...claims, sub: "other" }, "tools/call", { name: "whoami", arguments: {} });

    expect(mount).toHaveBeenCalledTimes(2);
    expect(mount.mock.calls[0][0]).not.toBe(mount.mock.calls[1][0]);
    expect(mount.mock.calls.map(([, actor]) => actor)).toEqual([
      { actorId: "owner", oauthClientId: "claude", scopes: ["nanobooks:read", "nanobooks:write"] },
      { actorId: "other", oauthClientId: "claude", scopes: ["nanobooks:read", "nanobooks:write"] },
    ]);
    expect(seen).toEqual(["owner", "other"]);
    expect(await first.text()).toContain("owner");
    expect(await second.text()).toContain("other");
  });

  it("creates the MCP handler once and reuses it for every request", async () => {
    fakeRequireMcpAuth();
    vi.mocked(createMcpHandler).mockClear();
    const endpoint = createMcpEndpoint({ auth, resource, tools: createTools().tools });

    await rpc(endpoint, claims, "tools/list");
    await rpc(endpoint, { ...claims, sub: "other" }, "tools/list");

    expect(createMcpHandler).toHaveBeenCalledTimes(1);
  });

  it("fails when the token claims do not describe an actor", async () => {
    fakeRequireMcpAuth();
    const endpoint = createMcpEndpoint({ auth, resource, tools: createTools().tools });

    await expect(rpc(endpoint, { client_id: "claude", scope: "nanobooks:read" }, "tools/list")).rejects.toThrow(
      "subject válido",
    );
  });
});
