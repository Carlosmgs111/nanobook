import { AccessCheckFailedError, AccessDeniedError } from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import { serializeEntry } from "../dto/SerializedEntry";
import type { ListReadableDocuments } from "../ListReadableDocuments";

/** Lista los documentos de un nanobook para un actor delegado; `ListReadableDocuments` autoriza la lectura. */
export class ListDocumentsForActor {
  constructor(private readonly listReadableDocuments: Pick<ListReadableDocuments, "execute">) {}

  async execute(actorId: string, nanobookId: string) {
    try {
      const listed = await this.listReadableDocuments.execute(nanobookId, { userId: actorId });
      if (listed.kind === "denied") {
        return Result.fail(new AccessDeniedError({ effect: "deny", reason: listed.reason }));
      }
      return Result.ok(listed.documents.map((document) => serializeEntry(document.parse())));
    } catch (error) {
      if (error instanceof AccessCheckFailedError) return Result.fail(error);
      throw error;
    }
  }
}
