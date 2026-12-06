/**
 * En qué sección está la página: controla qué muestra el encabezado (fuera de un libro no hay barra
 * lateral ni migas) y la última miga («Editar», «Nuevo documento», «Vista previa»). Es solo control de
 * UI: el libro y quien mira los resuelve navigation a partir de la petición.
 */
export interface NavigationContext {
  section: "project" | "read" | "edit" | "new" | "preview";
}
