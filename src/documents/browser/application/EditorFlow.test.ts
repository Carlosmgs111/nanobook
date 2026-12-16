import { describe, expect, it } from "vitest";
import { InitializeEditor } from "./InitializeEditor";
import { HandleEditorChange } from "./HandleEditorChange";
import { SessionStorageDocumentStorage } from "../infraestructure/storage/SessionStorageDocumentStorage";
import { buildSerializedEntry, FakeStorage } from "./test/factories";

function setup() {
  const storage = new SessionStorageDocumentStorage(new FakeStorage());
  return {
    storage,
    initialize: new InitializeEditor(storage),
    change: new HandleEditorChange(storage),
  };
}

describe("flujo del editor", () => {
  it("la primera apertura deja la base como borrador y los cambios lo reemplazan", () => {
    const { storage, initialize, change } = setup();
    const base = buildSerializedEntry();

    expect(initialize.execute(base).getValue()).toEqual(base);

    const edited = change.execute(base, "# Cuerpo").getValue();
    expect(edited).toMatchObject({ title: base.title, content: "# Cuerpo" });
    expect(storage.loadStagedDocument(base.documentId).getValue()).toEqual(edited);
    expect(initialize.execute(base).getValue()).toEqual(edited);
  });

  it("un cambio invalida la confirmación", () => {
    const { storage, change } = setup();
    const base = buildSerializedEntry();
    storage.saveConfirmedDocument(base.documentId, base);

    change.execute(base, "otro cuerpo");

    expect(storage.loadConfirmedDocument(base.documentId).getValue()).toBeNull();
  });

  it("el cuerpo editado conserva los ajustes ya aplicados al borrador", () => {
    const { storage, change } = setup();
    const base = buildSerializedEntry();
    storage.saveStagedDocument(base.documentId, { ...base, title: "Ajustado" });

    const edited = change.execute(base, "nuevo cuerpo").getValue();

    expect(edited).toMatchObject({ title: "Ajustado", content: "nuevo cuerpo" });
  });

  it("un borrador sin tocar se reemplaza cuando otro componente cambia el documento en el servidor", () => {
    const { initialize } = setup();
    const first = buildSerializedEntry({ content: "viejo", revision: 1 });
    initialize.execute(first);

    const moved = { ...first, content: "nuevo, desde la hoja", revision: 2 };

    expect(initialize.execute(moved).getValue()).toEqual(moved);
  });

  it("un borrador con cambios sin guardar se conserva aunque el servidor avance", () => {
    const { initialize, change } = setup();
    const first = buildSerializedEntry({ content: "viejo", revision: 1 });
    initialize.execute(first);
    const edited = change.execute(first, "mi cambio").getValue();

    const moved = { ...first, content: "nuevo, desde la hoja", revision: 2 };

    expect(initialize.execute(moved).getValue()).toEqual(edited);
  });

  it("si el borrador ya estaba guardado y el servidor avanzó, vuelve a la base nueva", () => {
    const { storage, initialize } = setup();
    const old = buildSerializedEntry();
    storage.saveStagedDocument(old.documentId, old);
    storage.saveConfirmedDocument(old.documentId, old);
    const serverVersion = { ...old, title: "Del servidor", version: "v2" };

    expect(initialize.execute(serverVersion).getValue()).toEqual(serverVersion);
  });
});
