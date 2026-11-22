import { z } from "zod";
import {
  AGENT_SCOPES,
  type AgentToolRegistry,
} from "../../../../shared/server/agents/AgentToolRegistry";
import type { ListDocumentsForActor } from "../../application/agents/ListDocumentsForActor";
import type { ReadDocumentForActor } from "../../application/agents/ReadDocumentForActor";
import type { CreateDocument } from "../../application/CreateDocument";
import type { UpdateDocument } from "../../application/UpdateDocument";
import {
  DocumentAlreadyExistsError,
  DocumentNotFoundError,
  DocumentRevisionConflictError,
  ParentNotFoundError,
} from "../../domain/errors";
import { DocumentPath } from "../../domain/DocumentPath";

/**
 * Una página de índice (`index` o cualquier ruta que termine en `/index`) muestra su título, su
 * descripción y la lista de los documentos que cuelgan de ella; su cuerpo no se renderiza. Un agente
 * que escribe ahí información crea contenido que nadie verá, y la escritura lo acepta sin quejarse.
 *
 * Devuelve un aviso si el contenido enviado a un índice tiene algo más que líneas en blanco y el
 * título de primer nivel (que es lo que crea el sistema), y `undefined` en cualquier otro caso.
 */
function indexBodyWarning(path: string, content: string): string | undefined {
  const documentPath = DocumentPath.create(path);
  if (!documentPath.isSuccess || !documentPath.getValue().isIndex()) return undefined;

  const hasBody = content.split("\n").some((line) => {
    const text = line.trim();
    return text !== "" && !/^#\s/.test(text);
  });
  if (!hasBody) return undefined;

  return `Aviso: «${path}» es un documento índice. Su página solo muestra el título, la descripción y la lista de los documentos que cuelgan de él; el cuerpo que enviaste no se muestra. Mueve esa información a un documento propio con create_document (por ejemplo con path «resumen») y deja el índice solo con título y descripción.`;
}

export interface DocumentAgentToolDeps {
  listDocuments: Pick<ListDocumentsForActor, "execute">;
  readDocument: Pick<ReadDocumentForActor, "execute">;
  createDocument: Pick<CreateDocument, "execute">;
  updateDocument: Pick<UpdateDocument, "execute">;
}

/** Define las herramientas de agente sobre documentos y el mapeo de sus errores. */
export function registerDocumentAgentTools(
  registry: AgentToolRegistry,
  { listDocuments, readDocument, createDocument, updateDocument }: DocumentAgentToolDeps,
) {
  registry.define({
    name: "list_documents",
    description:
      "Lista los documentos de un nanobook, con su contenido. En nanobooks grandes la respuesta es extensa; si solo necesitas uno, usa get_document. El documento `index` es solo el índice del nanobook (su id es root-<nanobookId>).",
    scope: AGENT_SCOPES.read,
    input: z.object({ nanobookId: z.string().min(1) }),
    handler: ({ actor, input }) => listDocuments.execute(actor.actorId, input.nanobookId),
  });
  registry.define({
    name: "get_document",
    description:
      "Devuelve un documento por su path, con su id, su revisión y su contenido. Léelo antes de modificarlo con update_document.",
    scope: AGENT_SCOPES.read,
    input: z.object({
      nanobookId: z.string().min(1),
      path: z.string().min(1),
    }),
    handler: ({ actor, input }) => readDocument.execute(actor.actorId, input.nanobookId, input.path),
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
  });
  registry.define({
    name: "create_document",
    description:
      "Crea un documento con la información. `content` es Markdown y admite bloques financieros; si los usas, consulta get_markdown_blocks_guide y valida con validate_markdown_blocks. No uses un path `index` ni que termine en `/index` para información: los índices no muestran su cuerpo, solo listan sus documentos. Si algún bloque es inválido o escribes cuerpo en un índice, el documento se guarda igualmente y la respuesta incluye un aviso con lo que debes corregir.",
    scope: AGENT_SCOPES.write,
    input: documentInput,
    // CreateDocument autoriza `write` por dentro.
    handler: ({ actor, input: { nanobookId, ...rest } }) =>
      createDocument.execute(nanobookId, { ...rest, author: rest.author ?? actor.actorId }, actor.actorId),
    audit: (input, document) => ({
      nanobookId: input.nanobookId,
      documentId: document.getDocumentId().getValue(),
    }),
  });
  registry.define({
    name: "update_document",
    description:
      "Reemplaza un documento existente. Envía su id y, para evitar pisar cambios ajenos, expectedRevision (de get_document). `content` admite los mismos bloques que create_document y la respuesta avisa si alguno es inválido. En un documento índice (`index` o `…/index`) cambia solo el título y la descripción: su cuerpo no se muestra, así que la respuesta avisa si le escribes contenido.",
    scope: AGENT_SCOPES.write,
    input: documentInput.extend({
      id: z.string().min(1),
      expectedRevision: z.number().int().positive().optional(),
    }),
    // UpdateDocument autoriza `write` por dentro.
    handler: ({ actor, input: { nanobookId, ...rest } }) =>
      updateDocument.execute(nanobookId, rest, actor.actorId),
    audit: (input) => ({ nanobookId: input.nanobookId, documentId: input.id }),
  });
  registry.decorate({
    tools: ["create_document", "update_document"],
    notes: (input) => indexBodyWarning(String(input.path ?? ""), String(input.content ?? "")),
  });
  registry.mapErrors((error) => {
    if (error instanceof DocumentNotFoundError || error instanceof ParentNotFoundError) {
      return { code: 404, error: error.message };
    }
    if (error instanceof DocumentAlreadyExistsError || error instanceof DocumentRevisionConflictError) {
      return { code: 409, error: error.message };
    }
    return undefined;
  });
}
