import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLayoutPieceRegistry } from "./LayoutPieceRegistry";
import { navigationLayoutPieces } from "../../navigation/server/layoutPieces";
import { documentsLayoutPieces } from "../../documents/server/layoutPieces";

describe("pieces offered by the composed modules", () => {
  it("register together and point to components that exist", () => {
    const registry = createLayoutPieceRegistry();
    registry.register([...navigationLayoutPieces, ...documentsLayoutPieces]);

    expect(registry.pieces.map((piece) => piece.name)).toEqual(["breadcrumb", "navigation", "toc", "protection", "document-settings", "document-layout"]);
    for (const piece of registry.pieces) expect(existsSync(`.${piece.component}`)).toBe(true);
  });

  it("accept no props", () => {
    for (const piece of [...navigationLayoutPieces, ...documentsLayoutPieces]) {
      expect(piece.props.safeParse({}).success).toBe(true);
      expect(piece.props.safeParse({ depth: 3 }).success).toBe(false);
    }
  });
});
