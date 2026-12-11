import type { LayoutContributionDefinition } from "../../layouts/contributions";

/**
 * Lo que `theme` aporta al cromo del layout: el control del modo de color en el menú «Vista» y el
 * controlador que mantiene el modo tras cada navegación. Viven en el servidor y no en `browser/index.ts`,
 * que también carga el Worker de la vista previa.
 */
export const themeLayoutContributions: readonly LayoutContributionDefinition[] = [
  {
    name: "color-mode",
    slot: "view-control",
    component: "/src/theme/browser/ui/components/ColorModeToggle.astro",
    label: "Modo de color",
  },
  {
    name: "theme-navigation",
    slot: "page-script",
    component: "/src/theme/browser/ui/components/ThemeClientScripts.astro",
  },
];
