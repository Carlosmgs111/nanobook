import { describe, expect, it } from "vitest";
import { AgentToolError } from "../../../../shared/server/agents/AgentToolError";
import { Result } from "../../../../shared/domain/Result";
import { toMcpTextResult, toMcpToolResult } from "./McpToolResult";

class SomeError extends Error {}
const mapper = (error: unknown) =>
  error instanceof SomeError ? { code: 404, error: error.message } : { code: 500, error: "genérico" };

describe("toMcpToolResult", () => {
  it("serializes successful values as MCP text content", () => {
    expect(toMcpToolResult(Result.ok({ id: "book-1" }))).toEqual({
      content: [{ type: "text", text: '{"id":"book-1"}' }],
    });
  });

  it("serializes a failure with the response of the given mapper", () => {
    const response = toMcpToolResult(Result.fail(new SomeError("no existe")), undefined, mapper);
    expect(response.isError).toBe(true);
    expect(JSON.parse(response.content[0].text)).toEqual({ code: 404, error: "no existe" });
  });

  it("does not expose an unexpected internal error by default", () => {
    const response = toMcpToolResult(Result.fail(new Error("connection string leaked")));
    expect(response.content[0].text).toBe('{"code":500,"error":"La operación no pudo completarse"}');
  });

  it("keeps the first content part intact and appends notes only on success", () => {
    const ok = toMcpToolResult(Result.ok({ id: "doc-1" }), "Aviso");
    expect(ok.content).toEqual([
      { type: "text", text: '{"id":"doc-1"}' },
      { type: "text", text: "Aviso" },
    ]);

    const failed = toMcpToolResult(Result.fail(new SomeError("x")), "Aviso", mapper);
    expect(failed.content).toHaveLength(1);
  });
});

describe("toMcpTextResult", () => {
  it("delivers a string as plain text, without JSON quoting", () => {
    const guide = ["# Guía", "línea"].join("\n");
    expect(toMcpTextResult(Result.ok(guide))).toEqual({
      content: [{ type: "text", text: guide }],
    });
  });

  it("appends notes after the plain text", () => {
    expect(toMcpTextResult(Result.ok("hola"), "Aviso").content).toEqual([
      { type: "text", text: "hola" },
      { type: "text", text: "Aviso" },
    ]);
  });

  it("falls back to the mapper for failures", () => {
    const response = toMcpTextResult(Result.fail(new SomeError("x")), undefined, mapper);
    expect(response.isError).toBe(true);
    expect(JSON.parse(response.content[0].text)).toMatchObject({ code: 404 });
  });

  it("delivers an AgentToolError as it is and hides any other failure behind a generic 500", () => {
    const deliberate = toMcpToolResult(Result.fail(new AgentToolError(404, "Recurso no encontrado")));
    expect(deliberate.isError).toBe(true);
    expect(JSON.parse(deliberate.content[0].text)).toEqual({ code: 404, error: "Recurso no encontrado" });

    const unexpected = toMcpToolResult(Result.fail(new Error("detalle interno")));
    expect(JSON.parse(unexpected.content[0].text)).toEqual({ code: 500, error: "La operación no pudo completarse" });
  });
});
