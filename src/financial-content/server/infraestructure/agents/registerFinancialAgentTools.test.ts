import { describe, expect, it } from "vitest";
import type { z } from "zod";
import { createBlockRegistry } from "../../../../rendering/shared";
import type { RegisterTools } from "../../../../agents/server";
import type { AgentToolDefinition } from "../../../../shared/server/agents/AgentToolDefinition";
import { financialBlocks } from "../../../browser/blocks";
import { financialAuthoringGuide } from "../../../shared/guide/financialAuthoringGuide";
import { registerFinancialAgentTools } from "./registerFinancialAgentTools";

type Tool = AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>;

function fakeRegistry() {
  const tools = new Map<string, Tool>();
  const registry: RegisterTools = {
    register: (tool) => void tools.set(tool.name, tool as unknown as Tool),
  };
  return { registry, tools };
}

function setup() {
  const blocks = createBlockRegistry();
  blocks.register(financialBlocks);
  const fake = fakeRegistry();
  registerFinancialAgentTools(fake.registry, blocks);
  return { ...fake, blocks };
}

const actor = { actorId: "owner", oauthClientId: "claude", scopes: ["nanobooks:read"] };
const fence = (name: string, body: string) => ["```" + name, body, "```"].join("\n");
const invalid = fence("price-chart", "series: {}");

describe("registerFinancialAgentTools", () => {
  it("defines the guide as a plain-text read tool", async () => {
    const { tools } = setup();

    const guide = tools.get("get_markdown_blocks_guide")!;
    expect(guide.scope).toBe("nanobooks:read");
    expect(guide.format).toBe("text");
    expect(guide.description).toContain("Devuelve la guía para escribir bloques financieros");
    expect((await guide.handler({ actor, input: {} })).getValue()).toBe(financialAuthoringGuide);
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

  it("accepts the authoring guide's own examples", async () => {
    const { tools } = setup();

    const outcome = await tools.get("validate_markdown_blocks")!.handler({ actor, input: { content: financialAuthoringGuide } });
    expect(outcome.getValue()).toEqual({ valid: true, issues: [] });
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
