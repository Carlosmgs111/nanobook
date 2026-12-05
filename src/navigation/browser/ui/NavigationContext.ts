import type { Subject } from "../../../authorization/server";
import type { NavigationBook } from "../../server";

/**
 * Lo que una página entrega a la navegación: en qué sección está y, dentro de un libro, las dos
 * identidades que solo se conocen al atender la petición (el libro y quien mira). Con ellas cada
 * componente de navigation resuelve por su cuenta lo que necesita.
 */
export type NavigationContext =
  | { section: "project"; book?: undefined; viewer?: undefined }
  | { section: "read" | "edit" | "new" | "preview"; book: NavigationBook; viewer: Subject };
