import { describe, expect, it } from "vitest";
import { documentOutline, provideDocumentOutline } from "./documentOutline";

describe("documentOutline", () => {
  it("hands the headings the page published to readers of the same request only", () => {
    const page = new Request("http://localhost/n/libro/doc");
    const other = new Request("http://localhost/n/libro/doc");
    const headings = [{ depth: 2, slug: "intro", text: "Intro" }];

    provideDocumentOutline(page, headings);

    expect(documentOutline(page)).toEqual(headings);
    expect(documentOutline(other)).toEqual([]);
  });
});
