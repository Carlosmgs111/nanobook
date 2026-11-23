import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createBlockRegistry } from "../../rendering/shared";
import { FinancialContentModule } from "./index";

describe("FinancialContentModule", () => {
  it("registers its blocks only when it is composed", () => {
    const blocks = createBlockRegistry();
    expect(blocks.blocks).toEqual([]);

    FinancialContentModule.create(blocks);

    expect(blocks.blocks.map(({ name }) => name).sort()).toEqual([
      "company-profile",
      "financial-chart",
      "financial-metrics",
      "financial-news",
      "financial-sources",
      "price-chart",
    ]);
  });

  it("registers components that exist", () => {
    const blocks = createBlockRegistry();
    FinancialContentModule.create(blocks);

    for (const { name, component } of blocks.blocks) {
      expect(existsSync(`.${component}`), name).toBe(true);
    }
  });
});
