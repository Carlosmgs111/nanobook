import type { z } from "zod";
import type { Result } from "../../domain/Result";

export const AGENT_SCOPES = {
  read: "nanobooks:read",
  write: "nanobooks:write",
} as const;

/** Identidad delegada de quien invoca la herramienta (token OAuth ya validado). */
export interface AgentToolActor {
  readonly actorId: string;
  readonly oauthClientId: string;
  readonly scopes: readonly string[];
}

/** Qué recurso tocó una escritura, para la auditoría. */
export interface AgentAuditTarget {
  readonly nanobookId: string;
  readonly documentId?: string;
}

export interface AgentToolDefinition<S extends z.ZodObject<z.ZodRawShape>, V = unknown> {
  readonly name: string;
  readonly description: string;
  /** Scope OAuth exigido antes de ejecutar; el módulo sigue autorizando el recurso por dentro. */
  readonly scope: string;
  readonly input: S;
  readonly handler: (call: { actor: AgentToolActor; input: z.infer<S> }) => Promise<Result<unknown, V>>;
  /** `"text"` entrega un valor `string` tal cual; por defecto es JSON. */
  readonly format?: "json" | "text";
  /** Si se define, una ejecución correcta se audita con este destino. */
  readonly audit?: (input: z.infer<S>, value: V) => AgentAuditTarget;
}

export interface AgentErrorResponse {
  readonly code: number;
  readonly error: string;
}

/** Devuelve `undefined` si no reconoce el error. */
export type AgentErrorMapper = (error: unknown) => AgentErrorResponse | undefined;

export interface AgentToolDecoration {
  readonly tools: readonly string[];
  /** Aviso extra para una ejecución correcta; `undefined` si no hay nada que decir. */
  readonly notes: (input: Record<string, unknown>) => string | undefined;
}

/** Lo único que un módulo conoce de las herramientas de agente. */
export interface AgentToolRegistry {
  define<S extends z.ZodObject<z.ZodRawShape>, V>(tool: AgentToolDefinition<S, V>): void;
  mapErrors(mapper: AgentErrorMapper): void;
  decorate(decoration: AgentToolDecoration): void;
}
