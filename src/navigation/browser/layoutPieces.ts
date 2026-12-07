import type { LayoutPiece } from "../../layouts/regions";

/** Piezas que aporta `navigation` al layout: cada una se resuelve sola desde la petición. */
export const navigationLayoutPieces: readonly LayoutPiece[] = [
  { region: "header-start", component: "/src/navigation/browser/components/SidebarNav/OpenSidebar.astro" },
  { region: "header-bottom", component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro" },
  { region: "sidebar", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro" },
];
