import { AccessCheckFailedError, Subject, type Authorizer } from "../../../../authorization/server";
import { Result } from "../../../../shared/domain/Result";
import { serializeEntry } from "../dto/SerializedEntry";
import type { ListReadableDocuments } from "../ListReadableDocuments";

/** Lista los documentos de un nanobook para un actor delegado, tras autorizar `read` sobre el nanobook. */
export class ListDocumentsForActor {
  constructor(
    private readonly listReadableDocuments: Pick<ListReadableDocuments, "execute">,
    private readonly authorizer: Authorizer,
  ) {}

  async execute(actorId: string, nanobookId: string) {
    const access = await this.authorizer.require({
      subject: Subject.of(actorId),
      action: "read",
      resource: { type: "nanobook", id: nanobookId },
    });
    if (!access.isSuccess) return Result.fail(access.getError());
    try {
      const documents = await this.listReadableDocuments.execute(nanobookId, { userId: actorId });
      return Result.ok(documents.map((document) => serializeEntry(document.parse())));
    } catch (error) {
      if (error instanceof AccessCheckFailedError) return Result.fail(error);
      throw error;
    }
  }
}
