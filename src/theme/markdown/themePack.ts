/**
 * Un paquete de estilo Markdown puede traer también su tema: los valores que cambia respecto al tema base
 * (`default`) en cada modo y la variante que elige por unidad. El catálogo oficial lo monta sobre la base.
 */
export interface ThemePackDefinition {
  /** Id del tema oficial que ofrece el paquete; coincide con el nombre de su carpeta. */
  readonly id: string;
  /** Valores de color, tipografía y forma que reemplazan a los del tema base, modo claro. */
  readonly light: Readonly<Record<string, string>>;
  /** Ídem en modo oscuro. */
  readonly dark: Readonly<Record<string, string>>;
  /** Variante elegida por unidad (ver `units.ts`); lo no listado usa `default`. */
  readonly markdown: Readonly<Record<string, string>>;
}
