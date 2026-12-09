import { z } from "zod";
import type { LayoutPieceDefinition } from "../../layouts/pieces";

const noProps = z.object({}).strict();

/**
 * Piezas que ofrece `navigation` a las regiones del layout; el documento decide dónde van. Viven en el
 * servidor (llevan esquemas zod) y no en `browser/index.ts`, que también carga el Worker de la vista previa.
 */
export const navigationLayoutPieces: readonly LayoutPieceDefinition[] = [
  {
    name: "breadcrumb",
    component: "/src/navigation/browser/components/Breadcrumb/Breadcrumb.astro",
    regions: ["header-bottom"],
    props: noProps,
  },
  {
    name: "navigation",
    component: "/src/navigation/browser/components/SidebarNav/SidebarNav.astro",
    regions: ["left-side", "right-side"],
    props: noProps,
    label: "Navegación",
  },
];
