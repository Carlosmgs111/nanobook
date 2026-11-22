import { z } from "zod";
import {
  AGENT_SCOPES,
  type AgentToolRegistry,
} from "../../../../shared/server/agents/AgentToolRegistry";
import type { CreateNanobook } from "../../application/CreateNanobook";
import type { LifeCycle } from "../../application/LifeCycle";
import type { ReadableNanobooks } from "../../application/ReadableNanobooks";
import { NanobookNotFoundError } from "../../domain/errors";

export interface NanobookAgentToolDeps {
  readable: ReadableNanobooks;
  createNanobook: Pick<CreateNanobook, "execute">;
  updateNanobook: LifeCycle["update"];
}

/** Define las herramientas de agente sobre nanobooks y el mapeo de sus errores. */
export function registerNanobookAgentTools(
  registry: AgentToolRegistry,
  { readable, createNanobook, updateNanobook }: NanobookAgentToolDeps,
) {
  registry.define({
    name: "list_nanobooks",
    description:
      "Lista los nanobooks a los que tiene acceso el usuario, con su id, slug, nombre y visibilidad.",
    scope: AGENT_SCOPES.read,
    input: z.object({}),
    handler: ({ actor }) => readable.list(actor.actorId),
  });
  registry.define({
    name: "get_nanobook",
    description: "Devuelve un nanobook por su id.",
    scope: AGENT_SCOPES.read,
    input: z.object({ nanobookId: z.string().min(1) }),
    handler: ({ actor, input }) => readable.get(actor.actorId, input.nanobookId),
  });
  registry.define({
    name: "create_nanobook",
    description:
      "Crea un nanobook. Si no indicas visibilidad, usa private. Nace con un documento índice (`index`) que NO muestra contenido, solo título, descripción y la lista de sus documentos: crea después, siempre, al menos un documento con create_document y escribe ahí la información.",
    scope: AGENT_SCOPES.write,
    input: z.object({
      name: z.string().min(1),
      slug: z.string().min(1),
      visibility: z.enum(["public", "private"]).optional(),
    }),
    handler: ({ actor, input }) => createNanobook.execute(actor.actorId, input),
    audit: (_input, nanobook) => ({ nanobookId: nanobook.getId() }),
  });
  registry.define({
    name: "update_nanobook",
    description: "Cambia el nombre, el slug o la visibilidad de un nanobook.",
    scope: AGENT_SCOPES.write,
    input: z.object({
      nanobookId: z.string().min(1),
      name: z.string().min(1).optional(),
      slug: z.string().min(1).optional(),
      visibility: z.enum(["public", "private"]).optional(),
    }),
    handler: ({ actor, input: { nanobookId, ...rest } }) =>
      updateNanobook(actor.actorId, nanobookId, rest),
    audit: (input) => ({ nanobookId: input.nanobookId }),
  });
  registry.mapErrors((error) =>
    error instanceof NanobookNotFoundError ? { code: 404, error: error.message } : undefined,
  );
}
