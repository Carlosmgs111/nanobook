import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "../../../../authorization/server";
import {
  InvalidNanobookError,
  InvalidNanobookSlugError,
  NanobookNotFoundError,
  NanobookSlugAlreadyTakenError,
} from "../../domain/errors";
import { translateNanobookToolError } from "./nanobookToolErrors";

describe("translateNanobookToolError", () => {
  it("translates the domain errors with their own message", () => {
    const cases: [Error, number][] = [
      [new NanobookNotFoundError("book-1"), 404],
      [new NanobookSlugAlreadyTakenError("mi-slug"), 409],
      [new InvalidNanobookError("nombre vacío"), 400],
      [new InvalidNanobookSlugError("Mi Slug"), 400],
    ];
    for (const [error, code] of cases) {
      expect(translateNanobookToolError(error)).toMatchObject({ code, message: error.message });
    }
  });

  it("translates access errors first", () => {
    expect(translateNanobookToolError(new AccessDeniedError({ effect: "deny", reason: "not-found" }))).toMatchObject({
      code: 404,
      message: "Recurso no encontrado",
    });
  });

  it("does not recognize unexpected errors", () => {
    expect(translateNanobookToolError(new Error("boom"))).toBeUndefined();
  });
});
