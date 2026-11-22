import {
  AccessCheckFailedError,
  AccessDeniedError,
  Subject,
  type Authorizer,
} from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import { DocumentNotFoundError } from "../../domain/errors";
import { serializeEntry } from "../dto/SerializedEntry";
import type { ReadDocument } from "../ReadDocument";

/** Lee un documento para un actor delegado, tras autorizar `read` sobre el nanobook. */
export class ReadDocumentForActor {
  constructor(
    private readonly readDocument: Pick<ReadDocument, "execute">,
    private readonly authorizer: Authorizer,
  ) {}

  async execute(actorId: string, nanobookId: string, path: string) {
    const access = await this.authorizer.require({
      subject: Subject.of(actorId),
      action: "read",
      resource: { type: "nanobook", id: nanobookId },
    });
    if (!access.isSuccess) return Result.fail(access.getError());
    try {
      const read = await this.readDocument.execute({
        nanobookId,
        path,
        viewer: {
          userId: async () => actorId,
          // Un agente no tiene cómo superar el desafío de contraseña.
          grantFor: () => undefined,
        },
      });
      if (read.kind === "not-found") return Result.fail(new DocumentNotFoundError(path));
      // Un agente no puede superar la contraseña: se trata como un acceso prohibido.
      if (read.kind === "challenge") {
        return Result.fail(new AccessDeniedError({ effect: "deny", reason: "forbidden" }));
      }
      return Result.ok(serializeEntry(read.document.parse()));
    } catch (error) {
      if (error instanceof AccessCheckFailedError) return Result.fail(error);
      throw error;
    }
  }
}
