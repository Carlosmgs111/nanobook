import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OfficialThemeCatalog } from "../../../shared/OfficialThemeCatalog";
import { InMemoryThemeRepository } from "../../../server/infraestructure/repository/InMemoryThemeRepository";
import { ResolveTheme } from "../../../server/application/ResolveTheme";
import { CompileTheme } from "../../../server/application/CompileTheme";

const unitSheets = () =>
  readdirSync("src/theme/markdown/default")
    .filter((name) => name.endsWith(".css"))
    .map((name) => readFileSync(`src/theme/markdown/default/${name}`, "utf8"))
    .join("\n");
// Las hojas Markdown viven en unidades por elemento; estas rutas históricas leen todas juntas.
const read = (path: string) =>
  path === "src/theme/themes/default/prose.css" || path === "src/theme/themes/default/markdown.css"
    ? readFileSync("src/theme/markdown/page.css", "utf8") + unitSheets()
    : readFileSync(path, "utf8");

const businessPresentationFiles = [
  "src/financial-content/browser/ui/styles/financial-content.css",
  "src/auth/browser/ui/AuthForm.astro",
  "src/profiles/browser/ui/ProfileForm.astro",
  "src/profiles/browser/ui/ProfilePage.astro",
  "src/nanobooks/browser/ui/NanobookCard.astro",
  "src/nanobooks/browser/ui/NanobooksPage.astro",
  "src/documents/browser/ui/components/EditorController.astro",
  "src/documents/browser/ui/components/DocumentEditor.astro",
  "src/documents/browser/ui/components/EditorStatus.astro",
  "src/documents/browser/ui/components/EditorToolbar.astro",
  "src/documents/browser/components/TableOfContents/TocIndicator.astro",
  "src/documents/browser/components/TableOfContents/TocNav.astro",
  "src/documents/browser/components/TableOfContents/TocToggle.astro",
  "src/documents/browser/ui/pages/DocumentPage.astro",
  "src/documents/browser/ui/pages/EditPage.astro",
  "src/documents/browser/ui/pages/NewPage.astro",
  "src/navigation/browser/components/Breadcrumb/Breadcrumb.astro",
  "src/navigation/browser/components/IndexList/DocumentIndex.astro",
  "src/navigation/browser/components/IndexList/IndexList.astro",
  "src/navigation/browser/components/SidebarNav/SidebarNav.astro",
  "src/layouts/components/SidePanel.astro",
  "src/layouts/components/SidePanelToggle.astro",
  "src/navigation/browser/components/SidebarNav/SidebarHeader.astro",
  "src/navigation/browser/components/SidebarNav/SidebarList.astro",
  "src/navigation/browser/components/SidebarNav/SidebarModeToggle.astro",
  "src/navigation/browser/components/SidebarNav/ToolTip.astro",
  "src/toast/browser/ToastHost.astro",
  "src/pages/verify-email.astro",
];

describe("official theme styles", () => {
  it("provides semantic interaction states and applies focus and selection", () => {
    const contract = read("src/theme/browser/ui/styles/contract.css");
    const base = read("src/shared/styles/base.css");
    expect(contract).toContain("--theme-action-hover:");
    expect(contract).toContain("--theme-action-active:");
    expect(contract).toContain("--theme-surface-hover:");
    // Los roles de navegación son del módulo `navigation`, no del contrato del tema.
    expect(contract).not.toContain("navigation");
    expect(read("src/navigation/browser/ui/styles/navigation.css")).toContain("--nb-navigation-selected-bg:");
    // El fondo de los paneles laterales es del layout (`--nb-layouts-drawer-backdrop`), no del contrato del tema.
    expect(contract).not.toContain("drawer-backdrop");
    expect(read("src/layouts/components/SidePanel.astro")).toContain("--nb-layouts-drawer-backdrop:");
    expect(contract).not.toContain("sidebar-backdrop");
    expect(base).toContain("::selection");
    expect(base).toContain("--theme-focus-ring");
  });
  it.each(["classic", "nanobook"] as const)("compiles both palettes for %s", async (theme) => {
    const resolved = await new ResolveTheme(
      new OfficialThemeCatalog(),
      new InMemoryThemeRepository(),
    ).execute({ kind: "official", id: theme });
    const css = new CompileTheme().execute(resolved).cssText;
    expect(css).toContain(":root[data-theme-key]");
    for (const mode of ["light", "dark"]) {
      for (const token of [
        "page-bg",
        "surface-bg",
        "text",
        "text-muted",
        "accent",
        "accent-text",
        "status-error",
        "status-warning",
        "status-success",
        "status-info",
        "border",
        "border-subtle",
        "font-body",
        "font-heading",
        "font-code",
        "font-scale",
        "control-radius",
        "panel-radius",
        "content-gap",
        "cover-radius",
        "cover-spine-width",
        "decoration-pattern-image",
        "decoration-pattern-step",
        "decoration-pattern-contrast",
        "decoration-shadow",
      ]) {
        expect(css).toContain(`--theme-${mode}-${token}:`);
      }
    }
  });

  it("writes width cuts in component styles as @media over the theme breakpoint, never @variant", () => {
    // Astro no entra en `@variant` al dar ámbito: deja `:global(...)` literal y el navegador descarta la regla.
    const astroFiles = (readdirSync("src", { recursive: true }) as string[])
      .filter((path) => path.endsWith(".astro"))
      .map((path) => `src/${path.replaceAll("\\", "/")}`);
    for (const path of astroFiles) {
      expect(read(path), path).not.toMatch(/@variant\s/);
    }
    expect(read("src/layouts/components/SidePanelToggle.astro")).toContain("@media (width < theme(--breakpoint-md))");
  });

  it("uses the semantic contract in shared visual primitives", () => {
    const files = [
      "src/shared/styles/base.css",
      "src/theme/themes/default/prose.css",
      "src/shared/styles/utilities.css",
      "src/shared/styles/components/hatch.css",
      "src/shared/styles/components/index-card.css",
      "src/layouts/components/LayoutShell.astro",
      "src/layouts/components/Header.astro",
      "src/layouts/components/Footer.astro",
      "src/layouts/components/Background.astro",
      "src/documents/browser/ui/components/DocumentActionLink.astro",
      "src/layouts/components/ContentWidthToggle.astro",
      "src/theme/browser/ui/components/ColorModeToggle.astro",
      "src/theme/browser/ui/styles/contract.css",
    ];

    for (const file of files) {
      const source = read(file);
      expect(source, file).not.toMatch(
        /var\(--(?:bg|text|muted|accent|grid-line(?:-strong|-subtle)?)\)/,
      );
      expect(source, file).not.toMatch(/\.light\b|classList\.toggle\(["']light["']/);
    }

    const contract = read("src/theme/browser/ui/styles/contract.css");
    const prose = read("src/theme/themes/default/prose.css");
    const markdown = read("src/theme/themes/default/markdown.css");
    // El código y la cita son de `rendering`: el contrato del tema ya no los define.
    expect(contract).not.toMatch(/content-(?:inline|block)-code|content-quote/);
    expect(contract).not.toContain("--theme-content-inline-code-bg");
    // El color del código es configuración del tema: la hoja de forma lo lee, el catálogo lo declara por modo.
    expect(markdown).toContain("background-color: var(--theme-md-pre-bg)");
    expect(markdown).toContain("color: var(--theme-md-pre-fg)");
    expect(markdown).toContain("background: var(--theme-md-code-bg)");
    const catalog = new OfficialThemeCatalog().get("default");
    expect(catalog.light["md-pre-bg"]).toContain("color-mix(in srgb, var(--theme-text) 88%");
    expect(catalog.dark["md-pre-bg"]).toBe("var(--theme-surface-bg)");
    expect(catalog.dark["md-pre-fg"]).toBe("var(--theme-text)");
    expect(Object.keys(catalog.light).filter((key) => key.startsWith("md-")).sort())
      .toEqual(Object.keys(catalog.dark).filter((key) => key.startsWith("md-")).sort());
    expect(prose).not.toContain('data-language="plaintext"');
    expect(markdown).not.toContain('data-language="plaintext"');
  });

  it("tightens line spacing only for graph code fences", () => {
    const prose = read("src/rendering/browser/styles/structure.css");

    expect(prose).toMatch(/\.md-body pre\s*>\s*code\.language-graph\s*\{[^}]*line-height:\s*1;[^}]*white-space:\s*pre;/s);
    expect(read("src/theme/themes/default/markdown.css")).not.toMatch(/\.prose pre code\s*\{[^}]*line-height:/s);
  });

  it("uses identity presets across the book shell and document components", () => {
    const contract = read("src/theme/browser/ui/styles/contract.css");
    const utilities = read("src/shared/styles/utilities.css");
    const hatch = read("src/shared/styles/components/hatch.css");
    const cards = read("src/shared/styles/components/index-card.css");
    const prose = read("src/theme/themes/default/prose.css");
    const shell = read("src/layouts/components/LayoutShell.astro");
    const header = read("src/layouts/components/Header.astro");
    const toc = read("src/documents/browser/components/TableOfContents/TocNav.astro");
    const auth = read("src/auth/browser/ui/AuthForm.astro");
    const toast = read("src/toast/browser/ToastHost.astro");
    const verifyEmail = read("src/pages/verify-email.astro");
    const headerSource = read("src/layouts/components/Header.astro");
    const tocSource = read("src/documents/browser/components/TableOfContents/TocNav.astro");
    const sidebar = read("src/navigation/browser/components/SidebarNav/SidebarNav.astro");
    const tooltip = read("src/navigation/browser/components/SidebarNav/ToolTip.astro");
    const documentIndex = read("src/navigation/browser/components/IndexList/DocumentIndex.astro");

    for (const variable of [
      "--theme-cover-radius",
      "--theme-cover-spine-width",
      "--theme-decoration-pattern-image",
      "--theme-decoration-pattern-step",
      "--theme-decoration-shadow",
    ]) {
      expect(contract).toContain(variable);
    }
    expect(hatch).toContain("var(--theme-decoration-pattern-image)");
    expect(cards).toContain("var(--theme-decoration-pattern-image)");
    expect(cards).toContain(".index-card[data-cover] .index-card-media");
    expect(cards).toContain("background-size: cover");
    expect(cards).toContain("var(--theme-cover-radius)");
    expect(cards).toContain("var(--theme-cover-spine-width)");
    expect(cards).toContain("var(--theme-decoration-shadow)");
    expect(prose).toContain("var(--theme-decoration-pattern-image)");
    expect(sidebar).not.toContain("background-image: var(--theme-decoration-pattern-image)");
    expect(sidebar).toContain("box-shadow: var(--theme-decoration-shadow)");
    expect(sidebar).toContain("border-radius: var(--theme-panel-radius)");
    for (const [file, source] of [["header", header], ["toc", toc], ["auth", auth], ["toast", toast], ["verify email", verifyEmail]] as const) {
      expect(source, file).toContain("var(--theme-decoration-shadow)");
    }
    for (const [file, source] of [["header", headerSource], ["toc", tocSource], ["sidebar", sidebar], ["tooltip", tooltip], ["document index", documentIndex]] as const) {
      expect(source, file).not.toMatch(/backdrop-filter|backdrop-blur/);
    }
  });

  it("keeps header menus above the compact TOC and document content below both", () => {
    const tocLayout = read("src/documents/browser/components/TableOfContents/TableOfContents.astro");
    const header = read("src/layouts/components/Header.astro");

    expect(tocLayout).toContain("md:z-40");
    expect(header).toContain('class="sticky top-0 z-50');
  });

  it("stores the color mode in a cookie, not in storage", () => {
    const toggle = read("src/theme/browser/ui/components/ColorModeToggle.astro");
    const scripts = read("src/theme/browser/ui/components/ThemeClientScripts.astro");
    expect(toggle).toContain("nanobook-color-mode=${next}");
    expect(toggle).toContain("root.dataset.colorMode = next");
    expect(toggle).not.toContain("localStorage");
    expect(scripts).not.toContain("localStorage");
    expect(scripts).not.toContain("classList");
  });

  it("reaches the layout only through its contributions, never by import", () => {
    for (const file of ["Header.astro", "LayoutShell.astro", "ContentWidthToggle.astro"]) {
      expect(read(`src/layouts/components/${file}`), file).not.toContain("theme/browser");
    }
    // Lo único de `theme/browser` que importan los documentos es lo que va en el <head>: la instalación del tema y
    // el orden de las capas. La resolución del tema va por el caso de uso `themeModule.resolvePageTheme`.
    for (const file of ["Layout.astro", "LandingLayout.astro"]) {
      const imports = [...read(`src/layouts/${file}`).matchAll(/from "(\.\.\/theme\/[^"]+)"/g)].map((match) => match[1]);
      expect(imports.sort(), file).toEqual([
        "../theme/browser/ui/LayerOrder.astro",
        "../theme/browser/ui/ThemeHead.astro",
        "../theme/server",
      ]);
    }
    expect(existsSync("src/layouts/theme")).toBe(false);
  });

  it("keeps color mode deterministic and excludes the removed system mode", () => {
    const preference = read("src/theme/server/application/ColorModePreference.ts");
    const toggle = read("src/theme/browser/ui/components/ColorModeToggle.astro");
    const contract = read("src/theme/browser/ui/styles/contract.css");
    const prose = read("src/theme/themes/default/prose.css");

    expect(preference).toContain('ColorModePreference = "light" | "dark"');
    expect(preference).toContain(': "light";');
    expect(toggle).toContain('root.dataset.colorMode || "light"');
    expect(toggle).not.toContain("matchMedia");
    for (const source of [toggle, contract, prose]) {
      expect(source).not.toContain('data-color-mode="system"');
      expect(source).not.toContain("prefers-color-scheme");
    }
    for (const unusedRole of [
      "--theme-danger",
      "--theme-content-code-bg",
      "--theme-content-code-text",
      "--theme-content-code-border",
      "--theme-content-code-grid",
      "--theme-content-code-glow",
      "--theme-content-table-header-bg",
      "--theme-decoration-grid",
      "--theme-decoration-overlay",
    ]) {
      expect(contract).not.toContain(unusedRole);
    }
  });

  it("keeps business presentation on semantic theme tokens", () => {
    for (const file of businessPresentationFiles) {
      const source = read(file);
      expect(source, file).not.toMatch(
        /var\(--(?:bg|text|muted|accent|grid-line(?:-strong|-subtle)?)\)/,
      );
      expect(source, file).not.toMatch(/\b(?:bg-black|text-white|text-black|border-black)\b/);
      expect(source, file).not.toMatch(/#(?:050505|f5f5f7|1a1a1a|e5e5e5|777777|737373)\b/i);
    }
  });

  it("keeps status colors and control geometry on the active theme contract", () => {
    const contract = read("src/theme/browser/ui/styles/contract.css");
    const base = read("src/shared/styles/base.css");
    const landing = read("src/application/browser/ui/LandingPage.astro");
    const status = read("src/documents/browser/ui/components/EditorStatus.astro");
    const toolbar = read("src/documents/browser/ui/components/EditorToolbar.astro");
    const toc = read("src/documents/browser/components/TableOfContents/TocNav.astro");
    const toast = read("src/toast/browser/ToastHost.astro");
    const prose = read("src/theme/themes/default/markdown.css");
    const nanobookCard = read("src/nanobooks/browser/ui/NanobookCard.astro");
    const nanobooksPage = read("src/nanobooks/browser/ui/NanobooksPage.astro");
    const newDocumentPage = read("src/documents/browser/ui/pages/NewPage.astro");

    expect(contract).toContain("--theme-status-error:");
    expect(prose).not.toMatch(/rgba?\(/);
    expect(prose).toContain("color-mix(in srgb, var(--theme-status-warning)");
    expect(prose).toContain("color-mix(in srgb, var(--theme-status-success)");
    expect(prose).toContain("color-mix(in srgb, var(--theme-status-info)");
    expect(base).toContain("var(--theme-control-radius)");
    for (const [file, source] of [
      ["landing", landing], ["editor status", status], ["editor toolbar", toolbar],
      ["TOC", toc], ["toast", toast], ["nanobook card", nanobookCard],
      ["nanobooks page", nanobooksPage], ["new document page", newDocumentPage],
    ] as const) {
      expect(source, file).not.toMatch(/#[0-9a-f]{3,8}\b/i);
      expect(source, file).not.toMatch(/\b(?:text|border|bg)-(?:red|green|blue|rose|emerald|amber)-\d{2,3}\b/);
    }

    expect(status).toContain("var(--theme-status-success)");
    expect(status).toContain("var(--theme-status-error)");
    expect(toolbar).toContain("var(--theme-status-error)");
    expect(toc).toContain("var(--theme-surface-hover)");
    expect(toc).not.toContain("#2c2c2ce2");
    expect(toc).not.toContain("#ffffff0d");
    expect(landing).toContain("var(--theme-font-body)");
    expect(landing).toContain("var(--theme-cover-radius)");
    expect(landing).toContain("var(--theme-cover-spine-width)");
    expect(landing).toContain("var(--theme-decoration-shadow)");
  });

  it("applies density and reading scale to the page layout", () => {
    const shell = read("src/layouts/components/LayoutShell.astro");
    const prose = read("src/theme/themes/default/prose.css");
    expect(shell).toContain("gap: var(--theme-content-gap)");
    expect(prose).toContain("margin-block-start: var(--theme-content-gap)");
    expect(prose).toContain("font-size: var(--theme-font-scale)");
  });

  it("themes header controls, the standard TOC panel, and page action controls", () => {
    const header = read("src/layouts/components/Header.astro");
    const toc = read("src/documents/browser/components/TableOfContents/TocNav.astro");
    const tocToggle = read("src/documents/browser/components/TableOfContents/TocToggle.astro");
    const actionLink = read("src/documents/browser/ui/components/DocumentActionLink.astro");
    const contentWidth = read("src/layouts/components/ContentWidthToggle.astro");
    const sidebarToggle = read("src/navigation/browser/components/SidebarNav/SidebarModeToggle.astro");

    expect(header).toContain("background: var(--theme-page-bg)");
    expect(header).toContain("color: var(--theme-text)");
    expect(header).toContain("border-radius: var(--theme-control-radius)");
    expect(header).toContain("var(--theme-surface-hover)");
    expect(toc).toContain("background: var(--theme-surface-bg)");
    expect(toc).toContain("border-radius: var(--theme-panel-radius)");
    expect(toc).toContain("box-shadow: var(--theme-decoration-shadow)");
    expect(toc).toContain("var(--theme-surface-hover)");
    expect(actionLink).toContain("var(--theme-control-radius)");
    expect(tocToggle).toContain('.toc-toggle[data-toc-mode="compact"]');
    expect(contentWidth).toContain('#content-width-toggle[data-content-mode="full"]');
    expect(sidebarToggle).toContain('.sidebar-mode-toggle[data-sidebar-mode="collapsed"]');
  });

  it("pre and tables take their look from tokens the theme defines, never from the theme's name", () => {
    const markdown = read("src/theme/themes/default/markdown.css");
    const prose = read("src/theme/themes/default/prose.css");
    expect(markdown).not.toMatch(/data-theme=/);
    expect(prose).not.toMatch(/data-theme=/);
    for (const retired of ["content-pattern-image", "table-banding", "table-header-fg", "table-header-bg", "decoration-corner-image", "decoration-glow", "reading-measure", "paragraph-gap", "decoration-pattern-color"]) {
      expect(read("src/theme/browser/ui/styles/contract.css")).not.toContain(`--theme-${retired}:`);
    }
    expect(markdown).not.toMatch(/--layer-\d|--glow-color|--border-(?:soft|medium|strong)\b|corner-image/);
  });

  it("the default theme is the only catalog entry and any other id resolves to it", () => {
    const catalog = new OfficialThemeCatalog();
    for (const id of ["default", "classic", "nanobook", "missing"]) expect(catalog.get(id).id).toBe("default");
  });
});
