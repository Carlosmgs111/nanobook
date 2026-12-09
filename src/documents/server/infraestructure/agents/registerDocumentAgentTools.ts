import { z } from "zod";
import type { RegisterTools } from "../../../../agents/server";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import { withToolErrors } from "../../../../shared/server/agents/AgentToolError";
import type { ListDocumentsForActor } from "../../application/agents/ListDocumentsForActor";
import type { ReadDocumentForActor } from "../../application/agents/ReadDocumentForActor";
import { Result } from "../../../../shared/domain/Result";
import { serializeEntry } from "../../application/dto/SerializedEntry";
import type { Document } from "../../domain/Document";
import type { CreateDocument } from "../../application/CreateDocument";
import type { UpdateDocument } from "../../application/UpdateDocument";
import { translateDocumentToolError } from "./documentToolErrors";

export interface DocumentAgentToolDeps {
  listDocuments: Pick<ListDocumentsForActor, "execute">;
  readDocument: Pick<ReadDocumentForActor, "execute">;
  createDocument: Pick<CreateDocument, "execute">;
  updateDocument: Pick<UpdateDocument, "execute">;
}

/** Lo que ve el agente de un documento guardado: la misma forma que `get_document`. */
function savedEntry(result: Result<Error, Document>) {
  return result.isSuccess ? Result.ok(serializeEntry(result.getValue().parse())) : Result.fail(result.getError());
}

/** Registra las herramientas de agente sobre documentos. */
export function registerDocumentAgentTools(
  agentTools: RegisterTools,
  {
    listDocuments,
    readDocument,
    createDocument,
    updateDocument,
  }: DocumentAgentToolDeps
) {
  const tools = withToolErrors(agentTools, translateDocumentToolError);
  tools.register({
    name: "list_documents",
    description:
      "Lista los documentos de un nanobook, con su contenido. En nanobooks grandes la respuesta es extensa; si solo necesitas uno, usa get_document. El documento `index` es solo el índice del nanobook (su id es root-<nanobookId>).",
    scope: AGENT_SCOPES.read,
    input: z.object({ nanobookId: z.string().min(1) }),
    handler: ({ actor, input }) =>
      listDocuments.execute(actor.actorId, input.nanobookId),
  });
  tools.register({
    name: "get_document",
    description:
      "Devuelve un documento por su path, con su id, su revisión y su contenido. Léelo antes de modificarlo con update_document.",
    scope: AGENT_SCOPES.read,
    input: z.object({
      nanobookId: z.string().min(1),
      path: z.string().min(1),
    }),
    handler: ({ actor, input }) =>
      readDocument.execute(actor.actorId, input.nanobookId, input.path),
  });
  const documentInput = z.object({
    nanobookId: z.string().min(1),
    path: z.string().min(1),
    title: z.string().min(1),
    description: z.string(),
    content: z.string(),
    author: z.string().optional(),
    cover: z.string().optional(),
    tags: z.array(z.string()).optional(),
    draft: z.boolean().optional(),
    position: z.number().int().optional(),
    layout: z
      .record(z.string(), z.unknown())
      .optional()
      .describe("Qué pieza ocupa cada región del layout (guía layout). Omitirlo al actualizar conserva el actual; {} lo vacía."),
  });
  tools.register({
    name: "create_document",
    description:
      "Crea un documento con la información. `content` es Markdown y admite bloques financieros; si los usas, consulta get_guide (tema financial-blocks) y valida con validate_markdown_blocks. No uses un path `index` ni que termine en `/index` para información: los índices son portadas que listan sus documentos con el bloque `index-list` (guía documents).",
    scope: AGENT_SCOPES.write,
    input: documentInput,
    // CreateDocument autoriza `write` por dentro.
    handler: async ({ actor, input: { nanobookId, ...rest } }) =>
      savedEntry(
        await createDocument.execute(
          nanobookId,
          { ...rest, author: rest.author ?? actor.actorId },
          actor.actorId
        )
      ),
    audit: (input, entry) => ({
      nanobookId: input.nanobookId,
      documentId: entry.metadata.id,
    }),
  });
  tools.register({
    name: "update_document",
    description:
      "Reemplaza un documento existente. Envía su id y, para evitar pisar cambios ajenos, expectedRevision (de get_document). `content` admite los mismos bloques que create_document. En un documento índice (`index` o `…/index`) cambia como mucho el título, la descripción o una introducción breve, y conserva el bloque `index-list`: sin él no lista sus documentos.",
    scope: AGENT_SCOPES.write,
    input: documentInput.extend({
      id: z.string().min(1),
      expectedRevision: z.number().int().positive().optional(),
    }),
    // UpdateDocument autoriza `write` por dentro.
    handler: async ({ actor, input: { nanobookId, ...rest } }) =>
      savedEntry(await updateDocument.execute(nanobookId, rest, actor.actorId)),
    audit: (input) => ({ nanobookId: input.nanobookId, documentId: input.id }),
  });
}
