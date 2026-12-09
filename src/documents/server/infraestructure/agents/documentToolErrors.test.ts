import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "../../../../authorization/server";
import {
  DocumentAlreadyExistsError,
  DocumentNotFoundError,
  DocumentRevisionConflictError,
  InvalidDocumentError,
  InvalidDocumentIdError,
  InvalidDocumentLayoutError,
  ParentNotFoundError,
} from "../../domain/errors";
import { translateDocumentToolError } from "./documentToolErrors";

describe("translateDocumentToolError", () => {
  it("translates the domain errors with their own message", () => {
    const cases: [Error, number][] = [
      [new InvalidDocumentIdError("x"), 400],
      [new InvalidDocumentError("doc-1", "sin título"), 400],
      [new ParentNotFoundError("padre"), 400],
      [new DocumentNotFoundError("doc-1"), 404],
      [new DocumentAlreadyExistsError("doc-1"), 409],
    ];
    for (const [error, code] of cases) {
      expect(translateDocumentToolError(error)).toMatchObject({ code, message: error.message });
    }
  });

  it("explains a revision conflict and tells the agent to read the document again", () => {
    const error = translateDocumentToolError(new DocumentRevisionConflictError("doc-1", 3, 5));

    expect(error?.code).toBe(409);
    expect(error?.message).toContain("revisión 3");
    expect(error?.message).toContain("La revisión actual es 5");
    expect(error?.message).toContain("get_document");
  });

  it("tells the agent which pieces of the layout are wrong", () => {
    const error = translateDocumentToolError(
      new InvalidDocumentLayoutError([{ region: "left-side", name: "ghost", message: "no existe" }]),
    );

    expect(error?.code).toBe(422);
    expect(error?.message).toContain("left-side · ghost: no existe");
  });

  it("translates access errors first", () => {
    expect(translateDocumentToolError(new AccessDeniedError({ effect: "challenge", kind: "password" }))).toMatchObject({
      code: 401,
    });
  });

  it("does not recognize unexpected errors", () => {
    expect(translateDocumentToolError(new Error("boom"))).toBeUndefined();
  });
});
