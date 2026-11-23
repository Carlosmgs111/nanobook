import { describe, expect, it } from "vitest";
import { joinNotes } from "./blockNotes";

describe("joinNotes", () => {
  it("keeps only the notes that exist, separated by a blank line", () => {
    expect(joinNotes("uno", undefined, "dos")).toBe("uno\n\ndos");
  });

  it("returns nothing when there is no note", () => {
    expect(joinNotes()).toBeUndefined();
    expect(joinNotes(undefined, undefined)).toBeUndefined();
  });
});
