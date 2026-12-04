import type { AccessRequest, Authorize, Decision, Policy } from "../../../../authorization/server";
import type { AccessGrantCodec, DocumentAccessRepository } from "../../domain/access/ports";

/**
 * Protección por contraseña: solo restringe lecturas. Nunca devuelve `allow`; la lectura la concede
 * la política del módulo dueño del nanobook y esta puede exigir un desafío.
 */
export class DocumentPasswordPolicy implements Policy {
  readonly appliesTo = ["document"] as const;

  constructor(
    private readonly accessRepository: DocumentAccessRepository,
    private readonly codec: AccessGrantCodec,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async evaluate(request: AccessRequest, authorize: Authorize): Promise<Decision> {
    if (request.action !== "read") return { effect: "abstain" };
    // La colección («los documentos del nanobook», `documentsResource`) no expone contenido:
    // la contraseña se aplica documento a documento.
    if (request.resource.attributes?.collection === true) return { effect: "abstain" };

    // Un recurso sin la marca calculada por el servidor nunca se lee.
    const secured = request.resource.attributes?.secured;
    if (typeof secured !== "boolean") return { effect: "deny", reason: "forbidden" };
    if (!secured) return { effect: "abstain" };

    // El escritor del nanobook no necesita contraseña.
    if ((await authorize({ ...request, action: "write" })).effect === "allow") return { effect: "abstain" };

    const documentId = request.resource.id;
    if (!(await this.hasValidGrant(documentId, request.subject.grantFor(documentId)))) {
      return { effect: "challenge", kind: "password" };
    }
    return { effect: "abstain" };
  }

  private async hasValidGrant(documentId: string, token: string | undefined): Promise<boolean> {
    if (!token) return false;

    const record = await this.accessRepository.get(documentId);
    // Un fallo de lectura o un hash ausente nunca concede acceso.
    if (!record.isSuccess) return false;
    const value = record.getValue();
    if (!value || value.passwordHash === null) return false;

    return this.codec.verify(token, {
      documentId,
      passwordVersion: value.passwordVersion,
      now: this.clock(),
    });
  }
}
