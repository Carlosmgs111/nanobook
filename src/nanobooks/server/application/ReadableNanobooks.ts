import { Subject, type Authorizer } from "../../../authorization/server";
import { Result } from "../../../shared/domain/Result";
import type { Reading } from "./Reading";

/** Lecturas de nanobook que se autorizan solas: no dependen de que el llamador verifique antes. */
export class ReadableNanobooks {
  constructor(
    private readonly reading: Pick<Reading, "getNanobookById" | "listNanobooks">,
    private readonly authorizer: Authorizer,
  ) {}

  list = (actorId: string) => this.reading.listNanobooks(actorId);

  get = async (actorId: string, nanobookId: string) => {
    const access = await this.authorizer.require({
      subject: Subject.of(actorId),
      action: "read",
      resource: { type: "nanobook", id: nanobookId },
    });
    if (!access.isSuccess) return Result.fail(access.getError());
    return this.reading.getNanobookById(nanobookId);
  };
}
