import type { Authorizer, Subject } from "../../../authorization/server";
import type { Reading } from "./Reading";

/** Lo que otros módulos pueden saber de un nanobook que el lector puede leer: su identidad y su nombre. */
export interface NanobookIdentity {
  id: string;
  slug: string;
  name: string;
}

/**
 * Identifica el nanobook de un slug para quien mira: devuelve su identidad solo si puede leerlo y `null`
 * si no existe o no puede (sin distinguir ambos casos). Una sola respuesta por petición: la ruta y los
 * componentes que lo piden en la misma petición comparten la búsqueda y la autorización.
 * Lanza `AccessCheckFailedError` o el error del repositorio si no puede decidir.
 */
export class IdentifyNanobook {
  private readonly identified = new WeakMap<Request, Map<string, Promise<NanobookIdentity | null>>>();

  constructor(
    private readonly reading: Pick<Reading, "getNanobookBySlug">,
    private readonly authorizer: Authorizer,
  ) {}

  execute = (request: Request, slug: string, viewer: Subject): Promise<NanobookIdentity | null> => {
    let bySlug = this.identified.get(request);
    if (!bySlug) this.identified.set(request, (bySlug = new Map()));
    let identity = bySlug.get(slug);
    if (!identity) {
      identity = this.identify(slug, viewer);
      bySlug.set(slug, identity);
    }
    return identity;
  };

  private async identify(slug: string, viewer: Subject): Promise<NanobookIdentity | null> {
    const found = await this.reading.getNanobookBySlug(slug);
    if (!found.isSuccess) throw found.getError();
    const nanobook = found.getValue();
    if (!nanobook) return null;
    const decision = await this.authorizer.authorize({
      subject: viewer,
      action: "read",
      resource: { type: "nanobook", id: nanobook.getId() },
    });
    if (decision.effect !== "allow") return null;
    return { id: nanobook.getId(), slug: nanobook.getSlug(), name: nanobook.getName() };
  }
}
