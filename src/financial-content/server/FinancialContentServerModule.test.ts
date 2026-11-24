import { describe, expect, it } from "vitest";
import type { AgentGuideDefinition } from "../../shared/server/agents/AgentGuideDefinition";
import { createBlockRegistry } from "../../rendering/shared";
import { FinancialContentServerModule } from "./index";

describe("FinancialContentServerModule", () => {
  it("registers its blocks and its authoring guides when it is composed", () => {
    const blocks = createBlockRegistry();
    const guides: AgentGuideDefinition[] = [];

    FinancialContentServerModule.create(blocks, { register: (guide) => void guides.push(guide) });

    expect(blocks.blocks.map(({ name }) => name)).toContain("price-chart");
    const topics = guides.map((guide) => guide.topic);
    expect(topics).toContain("financial-blocks");
    for (const { name } of blocks.blocks) expect(topics, name).toContain(name);
  });
});
