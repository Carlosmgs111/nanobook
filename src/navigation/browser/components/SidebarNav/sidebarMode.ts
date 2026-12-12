export type SidebarMode = "expanded" | "collapsed";

/** Cookie donde el botón guarda el modo; el servidor la lee para entregar la barra ya plegada o desplegada. */
export const SIDEBAR_MODE_COOKIE = "nanobook-sidebar-mode";

export function normalizeSidebarMode(value: string | undefined): SidebarMode {
  return value === "collapsed" ? "collapsed" : "expanded";
}
