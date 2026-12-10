import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { describe, expect, it } from "vitest";
import { createPageRegions } from "../pieces";
import SidePanel from "./SidePanel.astro";

// Las piezas de los laterales abren sus flotantes hacia el interior leyendo `[data-side-panel]` desde un
// ancestro (TocNav, ToolTip, SidebarList). Si el atributo cambia, se rompen sin avisar: este test lo fija.
describe("SidePanel", () => {
  it.each(["left", "right"] as const)("marca el lado %s en un ancestro de la región para las piezas", async (side) => {
    const html = await (await AstroContainer.create()).renderToString(SidePanel, {
      props: { side, regions: createPageRegions([], undefined) },
    });

    expect(html).toMatch(new RegExp(`<div[^>]*class="side-panel-frame"[^>]*data-side-panel="${side}"[^>]*>[\\s\\S]*id="${side}-side"`));
  });
});
