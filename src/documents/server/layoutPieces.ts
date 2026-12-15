import { z } from "zod";
import type { LayoutPieceDefinition } from "../../layouts/pieces";

/** Piezas que ofrece `documents` a las regiones del layout: la tabla de contenidos lee los títulos del contexto y el diálogo de protección (solo en la edición) lo que trae `editing`. */
export const documentsLayoutPieces: readonly LayoutPieceDefinition[] = [
  {
    name: "toc",
    component: "/src/documents/browser/components/TableOfContents/TableOfContents.astro",
    regions: ["left-side", "right-side"],
    props: z.object({}).strict(),
    label: "En esta página",
  },
  {
    name: "protection",
    component: "/src/documents/browser/components/ProtectionDialog/ProtectionDialog.astro",
    regions: ["overlay"],
    props: z.object({}).strict(),
    label: "Protección",
  },
];
