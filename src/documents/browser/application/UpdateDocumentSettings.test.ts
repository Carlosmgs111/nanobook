import { describe, expect, it } from "vitest";
import { UpdateDocumentSettings } from "./UpdateDocumentSettings";
import { SessionStorageDocumentStorage } from "../infraestructure/storage/SessionStorageDocumentStorage";
import { buildSerializedEntry, FakeStorage } from "./test/factories";

function setup() {
  const storage = new SessionStorageDocumentStorage(new FakeStorage());
  const base = buildSerializedEntry();
  storage.saveStagedDocument(base.documentId, base);
  storage.saveConfirmedDocument(base.documentId, base);
  return { storage, base, update: new UpdateDocumentSettings(storage) };
}

const settings = { title: "Nuevo", description: "Otra", tags: ["a"], draft: false };

describe("UpdateDocumentSettings", () => {
  it("aplica los ajustes al borrador, conserva el cuerpo e invalida la confirmación", () => {
    const { storage, base, update } = setup();

    const result = update.execute(base.documentId, {
      ...settings,
      cover: "c.png",
      draft: true,
      layout: { "left-side": ["navigation"] },
    });

    const staged = storage.loadStagedDocument(base.documentId).getValue();
    expect(result.getValue()).toEqual(staged);
    expect(staged).toMatchObject({
      title: "Nuevo",
      description: "Otra",
      content: base.content,
      metadata: { title: "Nuevo", tags: ["a"], cover: "c.png", draft: true, layout: { "left-side": ["navigation"] } },
    });
    expect(storage.loadConfirmedDocument(base.documentId).getValue()).toBeNull();
  });

  it("normaliza etiquetas y portada", () => {
    const { base, update } = setup();

    const result = update.execute(base.documentId, { ...settings, tags: [" a ", "", "a", "b"], cover: "  " });

    expect(result.getValue().metadata).toMatchObject({ tags: ["a", "b"], cover: undefined });
  });

  it("rechaza un título vacío sin tocar el borrador", () => {
    const { storage, base, update } = setup();

    const result = update.execute(base.documentId, { ...settings, title: "   " });

    expect(result.isSuccess).toBe(false);
    expect(storage.loadStagedDocument(base.documentId).getValue()).toEqual(base);
  });

  it("falla si no hay borrador", () => {
    const { update } = setup();

    expect(update.execute("otro", settings).isSuccess).toBe(false);
  });
});
