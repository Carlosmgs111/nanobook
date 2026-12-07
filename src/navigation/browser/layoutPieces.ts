import type { LayoutPiece } from "../../layouts/regions";

/** Piezas que aporta `navigation` al layout: cada una se resuelve sola desde la petición. */
export const navigationLayoutPieces: readonly LayoutPiece[] = [
  { region: "header-bottom", component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro" },
  { region: "left-side", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro", label: "Navegación" },
];
