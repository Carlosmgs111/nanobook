import { describe, expect, it } from "vitest";
import { InvalidDocumentLayoutError } from "../../domain/errors";
import { handleServiceError } from "./utils";

describe("handleServiceError", () => {
  it("answers an invalid layout with 422 and its issues", async () => {
    const issues = [{ region: "left-side", name: "ghost", message: "no existe" }];

    const response = handleServiceError(new InvalidDocumentLayoutError(issues));

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ issues });
  });
});
