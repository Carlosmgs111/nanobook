import { describe, expect, it } from "vitest";
import type { RegisterGuides } from "../../../../agents/server";
import { createBlockRegistry, validateMarkdownBlocks } from "../../../../rendering/shared";
import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";
import { financialBlocks } from "../../../browser/blocks";
import { financialGuideExamples } from "../../../shared/guide/financialAuthoringGuide";
import { registerFinancialAgentGuides } from "./registerFinancialAgentGuides";

function setup() {
  const guides = new Map<string, AgentGuideDefinition>();
  const registry: RegisterGuides = { register: (guide) => void guides.set(guide.topic, guide) };
  registerFinancialAgentGuides(registry);
  return guides;
}

describe("registerFinancialAgentGuides", () => {
  it("registers the general rules guide and one guide per block", () => {
    const guides = setup();

    expect([...guides.keys()].sort()).toEqual(["financial-blocks", ...Object.keys(financialGuideExamples)].sort());
    expect(guides.get("financial-blocks")!.content).toContain("Reglas que no admiten excepción");
  });

  it("gives each block guide its template and a summary for the index", () => {
    const guides = setup();

    for (const name of Object.keys(financialGuideExamples)) {
      const guide = guides.get(name)!;
      expect(guide.summary).toContain(name);
      expect(guide.content).toContain("```" + name + "\n");
    }
  });

  it("only offers templates that the real schemas accept", () => {
    const blocks = createBlockRegistry();
    blocks.register(financialBlocks);

    for (const guide of setup().values()) {
      expect(validateMarkdownBlocks(guide.content, blocks.blocks), guide.topic).toEqual([]);
    }
  });
});
