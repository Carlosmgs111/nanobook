import { accessToolError } from "../../../../authorization/server";
import { AgentToolError, type AgentToolErrorTranslator } from "../../../../shared/server/agents/AgentToolError";
import {
  DocumentAlreadyExistsError,
  DocumentNotFoundError,
  DocumentRevisionConflictError,
  InvalidDocumentError,
  InvalidDocumentIdError,
  InvalidDocumentLayoutError,
  ParentNotFoundError,
} from "../../domain/errors";

/** Errores de dominio de documentos que el agente debe ver con su código y su mensaje. */
function documentToolError(error: unknown): AgentToolError | undefined {
  if (error instanceof InvalidDocumentLayoutError) {
    return new AgentToolError(
      422,
      `${error.message}. Consulta get_guide (tema layout) para ver las piezas y sus regiones.`,
    );
  }
  if (
    error instanceof InvalidDocumentIdError ||
    error instanceof InvalidDocumentError ||
    error instanceof ParentNotFoundError
  ) {
    return new AgentToolError(400, error.message);
  }
  if (error instanceof DocumentNotFoundError) return new AgentToolError(404, error.message);
  if (error instanceof DocumentAlreadyExistsError) return new AgentToolError(409, error.message);
  if (error instanceof DocumentRevisionConflictError) {
    const current = error.actualRevision === undefined ? "" : ` La revisión actual es ${error.actualRevision}.`;
    return new AgentToolError(409, `${error.message}.${current} Vuelve a leerlo con get_document antes de reintentar.`);
  }
  return undefined;
}

/** Traductor de las herramientas de documentos: primero el acceso y luego sus propios errores. */
export const translateDocumentToolError: AgentToolErrorTranslator = (error) =>
  accessToolError(error) ?? documentToolError(error);
