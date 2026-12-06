import { z } from "zod";
import type { RegisterTools } from "../../../../agents/server";
import { AGENT_SCOPES } from "../../../../shared/server/agents/AgentToolDefinition";
import { withToolErrors } from "../../../../shared/server/agents/AgentToolError";
import type { CreateNanobook } from "../../application/CreateNanobook";
import type { LifeCycle } from "../../application/LifeCycle";
import type { ReadableNanobooks } from "../../application/ReadableNanobooks";
import { translateNanobookToolError } from "./nanobookToolErrors";

export interface NanobookAgentToolDeps {
  readable: ReadableNanobooks;
  createNanobook: Pick<CreateNanobook, "execute">;
  updateNanobook: LifeCycle["update"];
}

/** Registra las herramientas de agente sobre nanobooks. */
export function registerNanobookAgentTools(
  agentTools: RegisterTools,
  { readable, createNanobook, updateNanobook }: NanobookAgentToolDeps,
) {
  const tools = withToolErrors(agentTools, translateNanobookToolError);
  tools.register({
    name: "list_nanobooks",
    description:
      "Lista los nanobooks a los que tiene acceso el usuario, con su id, slug, nombre y visibilidad.",
    scope: AGENT_SCOPES.read,
    input: z.object({}),
    handler: ({ actor }) => readable.list(actor.actorId),
  });
  tools.register({
    name: "get_nanobook",
    description: "Devuelve un nanobook por su id.",
    scope: AGENT_SCOPES.read,
    input: z.object({ nanobookId: z.string().min(1) }),
    handler: ({ actor, input }) => readable.get(actor.actorId, input.nanobookId),
  });
  tools.register({
    name: "create_nanobook",
    description:
      "Crea un nanobook. Si no indicas visibilidad, usa private. Si ya tienes uno con ese slug, lo devuelve sin cambiarlo (comprueba el `id`); si el slug es de otra persona, falla con 409. Nace con un documento índice (`index`) que es solo la portada: título, descripción y la lista de sus documentos (bloque `index-list`): crea después, siempre, al menos un documento con create_document y escribe ahí la información (guía `nanobooks` en get_guide).",
    scope: AGENT_SCOPES.write,
    input: z.object({
      name: z.string().min(1),
      slug: z.string().min(1),
      visibility: z.enum(["public", "private"]).optional(),
    }),
    handler: ({ actor, input }) => createNanobook.execute(actor.actorId, input),
    audit: (_input, nanobook) => ({ nanobookId: nanobook.getId() }),
  });
  tools.register({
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
}
