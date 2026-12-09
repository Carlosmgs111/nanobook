import { describe, expect, it, vi } from "vitest";
import { createAuthorizer, Subject, type Policy } from "../../authorization/server";
import { InMemoryEventBus } from "../../shared/infrastructure/InMemoryEventBus";
import type { RegisterGuides, RegisterTools } from "../../agents/server";
import { DocumentPasswordPolicy } from "./infraestructure/access/DocumentPasswordPolicy";
import { DocumentModule } from ".";

vi.mock("../../shared/infrastructure/database/drizzleDatabase", () => ({ db: {} }));
vi.mock("astro:env/server", () => ({ BETTER_AUTH_SECRET: undefined }));

/** Hace de política del módulo dueño de un nanobook público: concede la lectura. */
const publicReaders: Policy = {
  appliesTo: ["document"],
  evaluate: async ({ action }) => (action === "read" ? { effect: "allow" } : { effect: "abstain" }),
};

async function compose() {
  const authorization = createAuthorizer();
  const register = vi.spyOn(authorization, "register");
  const names: string[] = [];
  const topics: string[] = [];
  const registry: RegisterTools = {
    register: (tool) => void names.push(tool.name),
  };
  const guides: RegisterGuides = { register: (guide) => void topics.push(guide.topic) };
  await DocumentModule.create(new InMemoryEventBus(), authorization, registry, guides, { validate: () => [], defaultLayout: {} });
  return { authorization, names, topics, registered: register.mock.calls.map(([policy]) => policy) };
}

describe("DocumentModule.create", () => {
  it("registra la política de contraseña para documentos", async () => {
    const { registered } = await compose();

    const policy = registered.find((candidate) => candidate instanceof DocumentPasswordPolicy);
    expect(policy).toBeDefined();
    expect(policy?.appliesTo).toContain("document");
  });

  it("registra las herramientas de agente de documentos", async () => {
    const { names } = await compose();
    expect(names).toEqual(["list_documents", "get_document", "create_document", "update_document"]);
  });

  it("registra la guía de uso de documentos para el agente", async () => {
    const { topics } = await compose();
    expect(topics).toEqual(["documents"]);
  });

  it("un documento protegido de un nanobook público exige desafío sin grant", async () => {
    const { authorization } = await compose();
    authorization.register(publicReaders);

    const decision = await authorization.authorize({
      subject: Subject.anonymous(),
      action: "read",
      resource: { type: "document", id: "d1", nanobookId: "nb-1", attributes: { secured: true } },
    });

    expect(decision).toEqual({ effect: "challenge", kind: "password" });
  });
});
