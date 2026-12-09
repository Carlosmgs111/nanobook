import type { DocumentLayoutIssue } from "../errors";
import type { LayoutPlacement } from "../layout/DocumentLayout";

/**
 * Contrasta las piezas que pide un documento con las que existen. `documents` no conoce el registro de
 * piezas: lo arma la composición (`Application`) con el de `layouts`.
 */
export type LayoutValidator = (placements: readonly LayoutPlacement[]) => readonly DocumentLayoutIssue[];
