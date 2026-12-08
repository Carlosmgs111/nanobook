import { z } from "zod";

/**
 * `index-list` no lleva datos: lista los hijos del documento que nombra el `context` de la página (lo reenvía el cuerpo del documento).
 * La fence puede ir vacía (YAML vacío es `null`).
 */
export const indexListProps = z.preprocess((value) => value ?? {}, z.object({}).strict());
