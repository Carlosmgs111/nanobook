import type { LayoutPiece } from "../../layouts/regions";

/** Piezas que aporta `navigation` al layout; cada una resuelve la navegación con el `context` de la página. */
export const navigationLayoutPieces: readonly LayoutPiece[] = [
  { region: "header-bottom", component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro" },
  { region: "left-side", component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro", label: "Navegación" },
];
