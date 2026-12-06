import { Result } from "../../../shared/domain/Result";
import { AccessCheckFailedError, AccessDeniedError } from "../domain/errors";
import type {
  AccessRequest,
  Authorize,
  Decision,
  Policy,
  ResolvedDecision,
  Subject,
} from "../domain/types";

export interface Authorizer {
  /** Lanza `AccessCheckFailedError` si una política falla por un error técnico. */
  authorize(request: AccessRequest): Promise<ResolvedDecision>;
  /** Como `authorize`, pero expresado como `Result`: solo `ok` cuando la decisión es `allow`. */
  require(
    request: AccessRequest
  ): Promise<Result<AccessDeniedError | AccessCheckFailedError, void>>;
}

/**
 * Vista completa del módulo: además de decidir, permite registrar políticas. La reciben solo los
 * compositores de cada módulo; los casos de uso reciben `Authorizer` y no pueden alterar las políticas.
 */
export interface Authorization extends Authorizer {
  /** Añade una política. Las peticiones posteriores la tienen en cuenta. */
  register(policy: Policy): void;
}

const DENY_REASONS: readonly string[] = [
  "unauthenticated",
  "forbidden",
  "not-found",
];

/** Literal nuevo en cada llamada: un consumidor que mute la decisión no afecta a las siguientes. */
const forbidden = (): ResolvedDecision => ({
  effect: "deny",
  reason: "forbidden",
});

/**
 * Motor de decisión. Conceder exige al menos un `allow` explícito y ningún `deny` ni `challenge`.
 *
 * Las políticas se guardan internamente (el arreglo inicial se copia) y se consultan en cada
 * llamada: cada módulo registra la suya con `register` al componerse. Hasta que una política se
 * registra no concede nada: falla cerrado.
 *
 * Las decisiones se memoizan por `Subject`: la misma pregunta (acción y recurso) del mismo sujeto
 * se evalúa una sola vez. Es seguro porque un `Subject` vive una sola petición (ver `Subject`): sus
 * decisiones se liberan con él. Un fallo técnico no se memoiza y registrar una política descarta lo
 * memoizado.
 */
export function createAuthorizer(
  initialPolicies: readonly Policy[] = []
): Authorization {
  const policies: Policy[] = [...initialPolicies];
  let memo = new WeakMap<Subject, Map<string, Promise<ResolvedDecision>>>();

  const authorize: Authorize = async (request) => {
    const key = keyOf(request);
    if (key === undefined) return evaluate(request);
    let decisions = memo.get(request.subject);
    if (!decisions) {
      decisions = new Map();
      memo.set(request.subject, decisions);
    }
    let decision = decisions.get(key);
    if (!decision) {
      const memoized = decisions;
      decision = evaluate(request);
      memoized.set(key, decision);
      decision.catch(() => {
        if (memoized.get(key) === decision) memoized.delete(key);
      });
    }
    // Copia en cada llamada: un consumidor que mute la decisión no afecta a los demás.
    return { ...(await decision) };
  };

  const evaluate = async (request: AccessRequest): Promise<ResolvedDecision> => {
    let decisions: Decision[];
    try {
      const applicable = policies.filter((policy) =>
        policy.appliesTo.includes(request.resource.type)
      );
      decisions = await Promise.all(
        applicable.map((policy) => policy.evaluate(request, authorize))
      );
    } catch (cause) {
      throw cause instanceof AccessCheckFailedError
        ? cause
        : new AccessCheckFailedError(cause);
    }
    return combine(decisions);
  };
  const require = async (request: AccessRequest) => {
    try {
      const decision = await authorize(request);
      return decision.effect === "allow"
        ? Result.ok()
        : Result.fail(new AccessDeniedError(decision));
    } catch (error) {
      return Result.fail(
        error instanceof AccessCheckFailedError
          ? error
          : new AccessCheckFailedError(error)
      );
    }
  };

  const register = (policy: Policy) => {
    policies.push(policy);
    memo = new WeakMap();
  };

  return {
    authorize,
    require,
    register,
  };
}

/**
 * Identifica la pregunta dentro de un mismo `Subject`. Sin una clave estable (atributos que no se
 * pueden serializar) la pregunta se evalúa sin memoizar.
 */
function keyOf({ action, resource }: AccessRequest): string | undefined {
  try {
    return JSON.stringify([action, resource.type, resource.id, resource.nanobookId ?? null, sorted(resource.attributes ?? {})]);
  } catch {
    return undefined;
  }
}

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, sorted((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

function combine(decisions: readonly Decision[]): ResolvedDecision {
  let challenge: ResolvedDecision | undefined;
  let allowed = false;
  for (const decision of decisions) {
    switch (decision?.effect) {
      case "deny":
        // Un motivo desconocido se normaliza; nunca llega al borde un `reason` sin traducción.
        return DENY_REASONS.includes(decision.reason)
          ? { effect: "deny", reason: decision.reason }
          : forbidden();
      case "challenge":
        // Solo `password` es un reto válido; cualquier otro kind se trata como deny.
        if (decision.kind !== "password") return forbidden();
        challenge ??= { effect: "challenge", kind: "password" };
        break;
      case "allow":
        allowed = true;
        break;
      case "abstain":
        break;
      default:
        // Una decisión malformada nunca concede.
        return forbidden();
    }
  }
  return challenge ?? (allowed ? { effect: "allow" } : forbidden());
}
