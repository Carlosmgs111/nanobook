import { describe, expect, it } from "vitest";

import {
  getTrustedApplicationOrigins,
  getMcpOAuthConfig,
  getMcpResource,
  isAgentClientMetadataUrlAllowed,
  isCodexClientMetadataUrlAllowed,
} from "./McpOAuthConfig";

describe("MCP OAuth configuration", () => {
  it("derives the protected resource and internal pages from a production origin", () => {
    expect(getMcpOAuthConfig("https://nanobook.example.com")).toEqual({
      resource: "https://nanobook.example.com/mcp",
      loginPage: "/login",
      consentPage: "/consent",
    });
  });

  it("resolves the protected resource from the configured origin, with the local default", () => {
    expect(getMcpResource("https://nanobook.example.com")).toBe("https://nanobook.example.com/mcp");
    expect(getMcpResource(undefined)).toBe("http://127.0.0.1:4322/mcp");
  });

  it("rejects a non-HTTPS production origin", () => {
    expect(() => getMcpOAuthConfig("http://nanobook.example.com")).toThrow(
      "MCP resource must use HTTPS outside loopback development.",
    );
  });

  it("allows loopback development", () => {
    expect(getMcpOAuthConfig("http://127.0.0.1:4322").resource).toBe(
      "http://127.0.0.1:4322/mcp",
    );
  });

  it("uses only the canonical origin as a Better Auth trusted origin in production", () => {
    expect(getTrustedApplicationOrigins("https://nanobook.example.com")).toEqual([
      "https://nanobook.example.com",
    ]);
  });

  it("allows the local HTTPS client origin during loopback development", () => {
    expect(getTrustedApplicationOrigins("http://127.0.0.1:4322")).toEqual([
      "http://127.0.0.1:4322",
      "https://localhost:3000",
    ]);
  });

  it.each([
    "https://nanobook.example.com/auth",
    "https://user:password@nanobook.example.com",
    "https://nanobook.example.com?unexpected=value",
    "https://nanobook.example.com#fragment",
  ])("rejects a trusted origin URL with non-origin components: %s", (baseURL) => {
    expect(() => getTrustedApplicationOrigins(baseURL)).toThrow(
      "MCP resource requires an application origin without a path, credentials, query or hash.",
    );
  });

  it.each([
    "https://chatgpt.com/oauth/client.json",
    "https://chatgpt.com/oauth/a-safe-callback-id/client.json",
    "https://chatgpt.com/oauth/codex/a-safe-callback-id/client.json",
  ])("allows a documented Codex CIMD client metadata URL: %s", (clientId) => {
    expect(
      isCodexClientMetadataUrlAllowed(clientId),
    ).toBe(true);
  });

  it("allows the documented Claude CIMD client metadata URL", () => {
    expect(
      isAgentClientMetadataUrlAllowed(
        "https://claude.ai/oauth/mcp-oauth-client-metadata",
      ),
    ).toBe(true);
  });

  it.each([
    "http://claude.ai/oauth/mcp-oauth-client-metadata",
    "https://claude.ai/oauth/other.json",
    "https://claude.ai/oauth/mcp-oauth-client-metadata?x=1",
    "https://evil.example.com/oauth/mcp-oauth-client-metadata",
    "https://user:pw@claude.ai/oauth/mcp-oauth-client-metadata",
  ])("rejects an untrusted Claude-like CIMD URL: %s", (clientId) => {
    expect(isAgentClientMetadataUrlAllowed(clientId)).toBe(false);
  });

  it.each([
    "http://chatgpt.com/oauth/codex/callback/client.json",
    "https://example.com/oauth/codex/callback/client.json",
    "https://chatgpt.com/oauth/codex/callback/other.json",
    "https://chatgpt.com/oauth/codex/callback/client.json?unexpected=value",
    "https://user:password@chatgpt.com/oauth/codex/callback/client.json",
  ])("rejects an untrusted CIMD URL: %s", (clientId) => {
    expect(isCodexClientMetadataUrlAllowed(clientId)).toBe(false);
  });
});
