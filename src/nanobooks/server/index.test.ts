import { describe, expect, it, vi } from "vitest";
import { createAuthorizer } from "../../authorization/server";
import { InMemoryEventBus } from "../../shared/infrastructure/InMemoryEventBus";
import type { AgentToolRegistry } from "../../shared/server/agents/AgentToolRegistry";
import { NanobookAccessPolicy } from "./infraestructure/access/NanobookAccessPolicy";
import { NanobookModule } from ".";

vi.mock("../../shared/infrastructure/database/drizzleDatabase", () => ({ db: {} }));
vi.mock("astro:env/server", () => ({ GITHUB_TOKEN: undefined, BETTER_AUTH_SECRET: undefined }));

const fakeRegistry = () => {
  const names: string[] = [];
  const registry: AgentToolRegistry = {
    define: (tool) => void names.push(tool.name),
    mapErrors: () => undefined,
    decorate: () => undefined,
  };
  return { names, registry };
};

describe("NanobookModule.create", () => {
  it("registra la política de acceso de nanobooks", async () => {
    const authorization = createAuthorizer();
    const register = vi.spyOn(authorization, "register");
    await NanobookModule.create(new InMemoryEventBus(), authorization, fakeRegistry().registry);

    const policy = register.mock.calls
      .map(([registered]) => registered)
      .find((candidate) => candidate instanceof NanobookAccessPolicy);
    expect(policy).toBeDefined();
    expect(policy?.appliesTo).toContain("nanobook");
  });

  it("registra las herramientas de agente de nanobooks y de documentos", async () => {
    const { names, registry } = fakeRegistry();
    await NanobookModule.create(new InMemoryEventBus(), createAuthorizer(), registry);
    expect(names).toEqual([
      "list_documents",
      "get_document",
      "create_document",
      "update_document",
      "list_nanobooks",
      "get_nanobook",
      "create_nanobook",
      "update_nanobook",
    ]);
  });
});
