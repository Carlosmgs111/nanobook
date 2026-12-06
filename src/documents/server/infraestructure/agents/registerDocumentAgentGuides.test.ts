import { describe, expect, it } from "vitest";
import type { AgentGuideDefinition } from "../../../../shared/server/agents/AgentGuideDefinition";
import { registerDocumentAgentGuides } from "./registerDocumentAgentGuides";

describe("registerDocumentAgentGuides", () => {
  it("registers the documents guide with the index rule", () => {
    const guides: AgentGuideDefinition[] = [];

    registerDocumentAgentGuides({ register: (guide) => void guides.push(guide) });

    expect(guides.map((guide) => guide.topic)).toEqual(["documents"]);
    const [guide] = guides;
    expect(guide.summary).toContain("documento índice");
    expect(guide.content).toContain("El documento índice: portada de su sección");
    expect(guide.content).toContain("index-list");
    expect(guide.content).toContain("root-<nanobookId>");
    expect(guide.content).toContain("siempre además al menos un documento propio");
    expect(guide.content).toContain("create_document");
    expect(guide.content).toContain("financial-blocks");
  });
});
