import { accessToolError } from "../../../../authorization/server";
import { AgentToolError, type AgentToolErrorTranslator } from "../../../../shared/server/agents/AgentToolError";
import {
  InvalidNanobookError,
  InvalidNanobookSlugError,
  NanobookNotFoundError,
  NanobookSlugAlreadyTakenError,
} from "../../domain/errors";

/** Errores de dominio de nanobooks que el agente debe ver con su código y su mensaje. */
function nanobookToolError(error: unknown): AgentToolError | undefined {
  if (error instanceof NanobookNotFoundError) return new AgentToolError(404, error.message);
  if (error instanceof NanobookSlugAlreadyTakenError) return new AgentToolError(409, error.message);
  if (error instanceof InvalidNanobookError || error instanceof InvalidNanobookSlugError) {
    return new AgentToolError(400, error.message);
  }
  return undefined;
}

/** Traductor de las herramientas de nanobooks: primero el acceso y luego sus propios errores. */
export const translateNanobookToolError: AgentToolErrorTranslator = (error) =>
  accessToolError(error) ?? nanobookToolError(error);
