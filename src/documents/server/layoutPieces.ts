import { z } from "zod";
import type { LayoutPieceDefinition } from "../../layouts/pieces";

/** Piezas que ofrece `documents` a las regiones del layout: la tabla de contenidos lee los títulos del contexto y los diálogos de la edición (ocultos al autor) lo que trae `editing`. */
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
    hidden: true,
  },
  {
    name: "document-settings",
    component: "/src/documents/browser/components/SettingsDialog/SettingsDialog.astro",
    regions: ["overlay"],
    props: z.object({}).strict(),
    label: "Propiedades",
    hidden: true,
  },
  {
    name: "document-layout",
    component: "/src/documents/browser/components/LayoutDialog/LayoutDialog.astro",
    regions: ["overlay"],
    props: z.object({}).strict(),
    label: "Diseño",
    hidden: true,
  },
];
