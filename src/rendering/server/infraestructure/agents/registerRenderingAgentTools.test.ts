import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { RegisterGuides, RegisterTools } from "../../../../agents/server";
import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";
import type { AgentToolDefinition } from "../../../../shared/server/agents/AgentToolDefinition";
import { createBlockRegistry } from "../../../shared";
import { registerRenderingAgentTools } from "./registerRenderingAgentTools";

type Tool = AgentToolDefinition<z.ZodObject<z.ZodRawShape>, unknown>;

const actor = { actorId: "owner", oauthClientId: "claude", scopes: ["nanobooks:read"] };

function setup() {
  const tools = new Map<string, Tool>();
  const guides = new Map<string, AgentGuideDefinition>();
  const blocks = createBlockRegistry();
  blocks.register([
    { name: "demo-chart", component: "/src/demo/Chart.astro", props: z.object({ title: z.string() }) },
  ]);
  const toolRegistry: RegisterTools = { register: (tool) => void tools.set(tool.name, tool as unknown as Tool) };
  const guideRegistry: RegisterGuides = { register: (guide) => void guides.set(guide.topic, guide) };
  registerRenderingAgentTools(toolRegistry, guideRegistry, blocks);
  return { tools, guides, blocks };
}

describe("registerRenderingAgentTools", () => {
  it("registers the common markdown-blocks guide", () => {
    const { guides } = setup();

    const guide = guides.get("markdown-blocks")!;
    expect(guide.summary).toContain("bloque");
    expect(guide.content).toContain("validate_markdown_blocks");
    expect(guide.content).toContain("get_guide");
  });

  it("defines validation as a read tool that reports validity and issues without saving", async () => {
    const { tools } = setup();

    const validate = tools.get("validate_markdown_blocks")!;
    expect(validate.scope).toBe("nanobooks:read");
    expect(validate.description).toContain("sin guardar nada");
    expect((await validate.handler({ actor, input: { content: "texto" } })).getValue()).toEqual({ valid: true, issues: [] });

    const invalid = "```demo-chart\ntitle: 3\n```";
    const outcome = (await validate.handler({ actor, input: { content: invalid } })).getValue() as {
      valid: boolean;
      issues: { block: string; line: number }[];
    };
    expect(outcome.valid).toBe(false);
    expect(outcome.issues[0]).toMatchObject({ block: "demo-chart", line: 1 });
  });

  it("validates against blocks registered after it was composed", async () => {
    const { tools, blocks } = setup();
    blocks.register([{ name: "late-block", component: "/src/demo/Late.astro", props: z.object({ n: z.number() }) }]);

    const outcome = await tools.get("validate_markdown_blocks")!.handler({
      actor,
      input: { content: "```late-block\nn: x\n```" },
    });
    expect((outcome.getValue() as { valid: boolean }).valid).toBe(false);
  });
});
