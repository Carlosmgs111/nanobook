import { z } from "zod";

/**
 * `index-list` no lleva datos: lista los hijos del índice de la ruta, que resuelve desde la petición.
 * La fence puede ir vacía (YAML vacío es `null`).
 */
export const indexListProps = z.preprocess((value) => value ?? {}, z.object({}).strict());
