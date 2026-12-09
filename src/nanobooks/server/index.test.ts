import { describe, expect, it, vi } from "vitest";
import { createAuthorizer } from "../../authorization/server";
import { InMemoryEventBus } from "../../shared/infrastructure/InMemoryEventBus";
import type { RegisterGuides, RegisterTools } from "../../agents/server";
import { NanobookAccessPolicy } from "./infraestructure/access/NanobookAccessPolicy";
import { NanobookModule } from ".";

vi.mock("../../shared/infrastructure/database/drizzleDatabase", () => ({ db: {} }));
vi.mock("astro:env/server", () => ({ BETTER_AUTH_SECRET: undefined }));

const fakeRegistry = () => {
  const names: string[] = [];
  const topics: string[] = [];
  const registry: RegisterTools = {
    register: (tool) => void names.push(tool.name),
  };
  const guides: RegisterGuides = { register: (guide) => void topics.push(guide.topic) };
  return { names, topics, registry, guides };
};

describe("NanobookModule.create", () => {
  it("registra la política de acceso de nanobooks", async () => {
    const authorization = createAuthorizer();
    const register = vi.spyOn(authorization, "register");
    const { registry, guides } = fakeRegistry();
    await NanobookModule.create(new InMemoryEventBus(), authorization, registry, guides, { validate: () => [], defaultLayout: {} });

    const policy = register.mock.calls
      .map(([registered]) => registered)
      .find((candidate) => candidate instanceof NanobookAccessPolicy);
    expect(policy).toBeDefined();
    expect(policy?.appliesTo).toContain("nanobook");
  });

  it("registra las herramientas de agente de nanobooks y de documentos", async () => {
    const { names, registry, guides } = fakeRegistry();
    await NanobookModule.create(new InMemoryEventBus(), createAuthorizer(), registry, guides, { validate: () => [], defaultLayout: {} });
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

  it("registra las guías de uso de documentos y de nanobooks", async () => {
    const { topics, registry, guides } = fakeRegistry();
    await NanobookModule.create(new InMemoryEventBus(), createAuthorizer(), registry, guides, { validate: () => [], defaultLayout: {} });
    expect(topics).toEqual(["documents", "nanobooks"]);
  });
});
