import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { createBlockRegistry } from "../../../../rendering/shared";
import type { RegisterGuides, RegisterTools } from "../../../../agents/server";
import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";
import type { AgentToolDefinition } from "../../../../shared/server/agents/AgentToolDefinition";
import { financialBlocks } from "../../../browser/blocks";
import { financialGuideExamples } from "../../../shared/guide/financialAuthoringGuide";
import { registerFinancialAgentTools } from "./registerFinancialAgentTools";

type Tool = AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>;

function fakeRegistry() {
  const tools = new Map<string, Tool>();
  const registry: RegisterTools = {
    register: (tool) => void tools.set(tool.name, tool as unknown as Tool),
  };
  const guides = new Map<string, AgentGuideDefinition>();
  const guideRegistry: RegisterGuides = { register: (guide) => void guides.set(guide.topic, guide) };
  return { registry, tools, guideRegistry, guides };
}

function setup() {
  const blocks = createBlockRegistry();
  blocks.register(financialBlocks);
  const fake = fakeRegistry();
  registerFinancialAgentTools(fake.registry, fake.guideRegistry, blocks);
  return { ...fake, blocks };
}

const actor = { actorId: "owner", oauthClientId: "claude", scopes: ["nanobooks:read"] };
const fence = (name: string, body: string) => ["```" + name, body, "```"].join("\n");
const invalid = fence("price-chart", "series: {}");

describe("registerFinancialAgentTools", () => {
  it("registers the general rules guide and one guide per block", () => {
    const { guides } = setup();

    expect([...guides.keys()].sort()).toEqual(["financial-blocks", ...Object.keys(financialGuideExamples)].sort());
    expect(guides.get("financial-blocks")!.content).toContain("Reglas que no admiten excepción");
  });

  it("gives each block guide its template and a summary for the index", () => {
    const { guides } = setup();

    for (const name of Object.keys(financialGuideExamples)) {
      const guide = guides.get(name)!;
      expect(guide.summary).toContain(name);
      expect(guide.content).toContain("```" + name + "\n");
    }
  });

  it("does not expose the former single-guide tool", () => {
    const { tools } = setup();

    expect(tools.has("get_markdown_blocks_guide")).toBe(false);
  });

  it("defines validation that reports validity and issues without saving", async () => {
    const { tools } = setup();

    const validate = tools.get("validate_markdown_blocks")!;
    expect(validate.scope).toBe("nanobooks:read");
    expect(validate.description).toContain("sin guardar nada");
    expect((await validate.handler({ actor, input: { content: "texto" } })).getValue()).toEqual({ valid: true, issues: [] });
    const outcome = (await validate.handler({ actor, input: { content: invalid } })).getValue() as {
      valid: boolean;
      issues: { block: string }[];
    };
    expect(outcome.valid).toBe(false);
    expect(outcome.issues[0]).toMatchObject({ block: "price-chart" });
  });

  it("accepts the guides' own examples", async () => {
    const { tools, guides } = setup();

    for (const guide of guides.values()) {
      const outcome = await tools.get("validate_markdown_blocks")!.handler({ actor, input: { content: guide.content } });
      expect(outcome.getValue(), guide.topic).toEqual({ valid: true, issues: [] });
    }
  });

  it("validates against blocks registered after it was composed", async () => {
    const { tools, blocks } = setup();
    blocks.register([
      {
        name: "price-demo",
        component: "/src/application/browser/components/CounterDemo/CounterDemo.astro",
        props: (blocks.find("price-chart") as { props: never }).props,
      },
    ]);

    const outcome = await tools.get("validate_markdown_blocks")!.handler({
      actor,
      input: { content: fence("price-demo", "series: {}") },
    });
    expect((outcome.getValue() as { valid: boolean }).valid).toBe(false);
  });
});
