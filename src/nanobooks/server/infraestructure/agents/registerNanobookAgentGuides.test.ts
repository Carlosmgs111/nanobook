import { describe, expect, it } from "vitest";
import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";
import { registerNanobookAgentGuides } from "./registerNanobookAgentGuides";

describe("registerNanobookAgentGuides", () => {
  it("registers the nanobooks guide pointing to the documents guide", () => {
    const guides: AgentGuideDefinition[] = [];

    registerNanobookAgentGuides({ register: (guide) => void guides.push(guide) });

    expect(guides.map((guide) => guide.topic)).toEqual(["nanobooks"]);
    expect(guides[0].content).toContain("create_document");
    expect(guides[0].content).toContain("`documents`");
  });
});
