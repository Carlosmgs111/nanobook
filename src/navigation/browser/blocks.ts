import type { ComponentBlockDefinition } from "../../rendering/shared";
import { indexListProps } from "./components/IndexList/IndexList.schema";

/** Bloques que aporta `navigation`: datos puros (rutas y esquemas) que también carga el Worker de la vista previa. */
export const indexListBlock: ComponentBlockDefinition = {
  name: "index-list",
  component: "/src/navigation/browser/components/IndexList/IndexList.astro",
  props: indexListProps,
};

export const navigationBlocks: readonly ComponentBlockDefinition[] = [indexListBlock];
