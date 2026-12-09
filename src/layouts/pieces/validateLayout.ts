import type { LayoutPieceRegistry } from "./LayoutPieceRegistry";
import { LAYOUT_REGIONS, LAYOUT_REGION_CARDINALITY, isLayoutRegion, type LayoutRegionName } from "./regions";

/** Una pieza que pide el documento, tal como la escribió. */
export interface LayoutPlacementInput {
  region: string;
  name: string;
  props: Record<string, unknown>;
}

/** Una pieza lista para dibujarse: existe, va en una región que admite y sus props validan. */
export interface PlacedLayoutPiece {
  region: LayoutRegionName;
  name: string;
  component: string;
  props: Record<string, unknown>;
  label?: string;
}

export type LayoutIssueKind =
  | "unknown-region"
  | "unknown-piece"
  | "region-not-allowed"
  | "invalid-props"
  | "cardinality-exceeded";

export interface LayoutIssue {
  region: string;
  name: string;
  kind: LayoutIssueKind;
  message: string;
}

/** Contrasta lo que pide el documento con el registro. Función pura: no lanza nunca. */
export function validateLayout(
  registry: LayoutPieceRegistry,
  placements: readonly LayoutPlacementInput[],
): { pieces: PlacedLayoutPiece[]; issues: LayoutIssue[] } {
  const pieces: PlacedLayoutPiece[] = [];
  const issues: LayoutIssue[] = [];
  const issue = (placement: LayoutPlacementInput, kind: LayoutIssueKind, message: string) =>
    issues.push({ region: placement.region, name: placement.name, kind, message });

  for (const placement of placements) {
    const { region, name, props } = placement;
    if (!isLayoutRegion(region)) {
      issue(placement, "unknown-region", `la región "${region}" no existe; regiones: ${LAYOUT_REGIONS.join(", ")}`);
      continue;
    }
    const definition = registry.find(name);
    if (!definition) {
      const known = registry.pieces.map((piece) => piece.name).join(", ") || "ninguna";
      issue(placement, "unknown-piece", `la pieza "${name}" no existe; piezas: ${known}`);
      continue;
    }
    if (!definition.regions.includes(region)) {
      issue(placement, "region-not-allowed", `"${name}" solo puede ir en: ${definition.regions.join(", ")}`);
      continue;
    }
    const parsed = definition.props.safeParse(props);
    if (!parsed.success) {
      const detail = parsed.error.issues.map((problem) => `${problem.path.join(".") || "props"}: ${problem.message}`).join("; ");
      issue(placement, "invalid-props", `props de "${name}" inválidos: ${detail}`);
      continue;
    }
    if (LAYOUT_REGION_CARDINALITY[region] === "one" && pieces.some((piece) => piece.region === region)) {
      issue(placement, "cardinality-exceeded", `la región "${region}" admite una sola pieza`);
      continue;
    }
    pieces.push({
      region,
      name,
      component: definition.component,
      props: parsed.data as Record<string, unknown>,
      label: definition.label,
    });
  }
  return { pieces, issues };
}
