import { describe, expect, it } from "vitest";
import type {
  AgentToolDecoration,
  AgentToolDefinition,
  AgentToolRegistry,
} from "../../../shared/server/agents/AgentToolRegistry";
import type { z } from "zod";
import { registerAuthoringTools } from "./registerAuthoringTools";
import type { MarkdownBlockAdvisor } from "./ports/MarkdownBlockAdvisor";

type Tool = AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>;

function fakeRegistry() {
  const tools = new Map<string, Tool>();
  const decorations: AgentToolDecoration[] = [];
  const registry: AgentToolRegistry = {
    define: (tool) => void tools.set(tool.name, tool as unknown as Tool),
    mapErrors: () => undefined,
    decorate: (decoration) => void decorations.push(decoration),
  };
  return { registry, tools, decorations };
}

const issue = { block: "price-chart", line: 3, path: "symbol", message: "falta" };
const advisor: MarkdownBlockAdvisor = {
  guide: () => "# Guía de bloques",
  validate: (content) => (content.includes("MAL") ? [issue] : []),
};
const actor = { actorId: "owner", oauthClientId: "claude", scopes: ["nanobooks:read"] };

describe("registerAuthoringTools", () => {
  it("defines the guide as a plain-text read tool", async () => {
    const { registry, tools } = fakeRegistry();
    registerAuthoringTools(registry, advisor);

    const guide = tools.get("get_markdown_blocks_guide")!;
    expect(guide.scope).toBe("nanobooks:read");
    expect(guide.format).toBe("text");
    expect(guide.description).toContain("Devuelve la guía para escribir bloques financieros");
    const result = await guide.handler({ actor, input: {} });
    expect(result.getValue()).toBe("# Guía de bloques");
  });

  it("defines validation that reports validity and issues without saving", async () => {
    const { registry, tools } = fakeRegistry();
    registerAuthoringTools(registry, advisor);

    const validate = tools.get("validate_markdown_blocks")!;
    expect(validate.scope).toBe("nanobooks:read");
    expect(validate.description).toContain("sin guardar nada");
    expect((await validate.handler({ actor, input: { content: "ok" } })).getValue()).toEqual({ valid: true, issues: [] });
    expect((await validate.handler({ actor, input: { content: "MAL" } })).getValue()).toEqual({ valid: false, issues: [issue] });
  });

  it("decorates create_document and update_document with the block warning only", () => {
    const { registry, decorations } = fakeRegistry();
    registerAuthoringTools(registry, advisor);

    expect(decorations).toHaveLength(1);
    const [decoration] = decorations;
    expect(decoration.tools).toEqual(["create_document", "update_document"]);
    expect(decoration.notes({ path: "nota", content: "ok" })).toBeUndefined();
    expect(decoration.notes({ path: "nota", content: "MAL" })).toContain("línea 3 · price-chart");
    // El aviso de índice es de `documents`: aquí un índice con cuerpo válido no avisa de nada.
    expect(decoration.notes({ path: "index", content: "# T\n\nok" })).toBeUndefined();
  });
});
