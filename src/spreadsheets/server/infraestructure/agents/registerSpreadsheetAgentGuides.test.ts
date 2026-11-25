import { describe, expect, it } from "vitest";
import type { RegisterGuides } from "../../../../agents/server";
import { createBlockRegistry, validateMarkdownBlocks } from "../../../../rendering/shared";
import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";
import { spreadsheetBlocks } from "../../../browser/blocks";
import { registerSpreadsheetAgentGuides, spreadsheetGuideExamples } from "./registerSpreadsheetAgentGuides";

function setup() {
  const guides = new Map<string, AgentGuideDefinition>();
  const registry: RegisterGuides = { register: (guide) => void guides.set(guide.topic, guide) };
  registerSpreadsheetAgentGuides(registry);
  return guides;
}

describe("registerSpreadsheetAgentGuides", () => {
  it("registers one guide per block with its template and a summary", () => {
    const guides = setup();

    expect([...guides.keys()].sort()).toEqual(Object.keys(spreadsheetGuideExamples).sort());
    for (const name of Object.keys(spreadsheetGuideExamples)) {
      const guide = guides.get(name)!;
      expect(guide.summary).toContain(name);
      expect(guide.content).toContain("```" + name + "\n");
    }
  });

  it("only offers templates that the real schemas accept", () => {
    const blocks = createBlockRegistry();
    blocks.register(spreadsheetBlocks);

    for (const guide of setup().values()) {
      expect(validateMarkdownBlocks(guide.content, blocks.blocks), guide.topic).toEqual([]);
    }
  });
});
