import { describe, expect, it, vi } from "vitest";
import { createAuthorizer, Subject, type Policy } from "../../../authorization/server";
import { CanWriteDocuments } from "./CanWriteDocuments";

const ownerWrites: Policy = {
  appliesTo: ["document"],
  evaluate: async ({ action, subject }) =>
    action === "write" && (await subject.userId()) === "owner" ? { effect: "allow" } : { effect: "abstain" },
};

describe("CanWriteDocuments", () => {
  it("asks to write the nanobook's documents and answers whether it is granted", async () => {
    const authorizer = createAuthorizer([ownerWrites]);
    const authorize = vi.spyOn(authorizer, "authorize");
    const canWrite = new CanWriteDocuments(authorizer);

    expect(await canWrite.execute("book", Subject.of("owner"))).toBe(true);
    expect(await canWrite.execute("book", Subject.of("visitor"))).toBe(false);
    expect(await canWrite.execute("book", Subject.anonymous())).toBe(false);
    expect(authorize).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "write",
        resource: { type: "document", id: "book/*", nanobookId: "book", attributes: { collection: true } },
      }),
    );
  });
});
