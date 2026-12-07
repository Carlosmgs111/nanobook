import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(path, "utf8");

describe("navigation shell", () => {
  it("reuses an account state supplied by the route and keeps project destinations in the header", () => {
    const layout = read("src/layouts/Layout.astro");
    const shell = read("src/layouts/components/LayoutShell.astro");
    const header = read("src/layouts/components/Header.astro");

    expect(layout).toContain('Object.hasOwn(Astro.props, "session")');
    expect(layout).toContain("const session = hasSuppliedSession");
    expect(shell).toContain("userName={userName}");
    expect(header).toContain('href="/"');
    expect(header).toContain('href="/#nanobooks-publicos"');
    expect(header).toContain('href="/nanobooks"');
    expect(header).toContain('href="/themes"');
    expect(header).toContain('href="/profile"');
    expect(header).toContain("Ingresar");
    expect(header).toContain("data-auth-required");
    expect(header).toContain("data-auth-anonymous");
    expect(shell).not.toContain("AuthStatusController");
    expect(header).not.toContain("editHref");
    expect(header).not.toContain("newHref");
  });

  it("keeps document actions beside the content and lets documents decide who can edit", () => {
    const page = read("src/documents/browser/ui/pages/DocumentPage.astro");
    const index = read("src/navigation/browser/components/IndexList/IndexList.astro");
    const editor = read("src/documents/browser/ui/pages/EditPage.astro");
    const action = read("src/documents/browser/ui/components/DocumentActionLink.astro");

    // documents decide el permiso de edición; la página no pregunta al autorizador por su cuenta.
    expect(page).toContain("documentModule.canWriteDocuments.execute");
    expect(page).not.toContain("app.authorizer");
    expect(page).toContain("session={user}");
    // La página conoce al lector real también en un nanobook público: ya no aplaza las acciones al
    // navegador ni entrega el id del propietario en el HTML.
    expect(page).toContain("app.authServerModule.viewerFor(Astro.request)");
    expect(page).not.toContain("deferOwnerActions");
    expect(page).not.toContain("getOwnerId");
    expect(action).toContain("href={href}");
    // Las acciones son del documento: la página las pinta; el índice de navigation solo lista los hijos.
    expect(page).toContain('label="Nuevo en esta sección"');
    expect(index).not.toContain("DocumentActionLink");
    // El índice recibe del cuerpo del documento el contexto de la página, no identidades sueltas.
    expect(index).toContain("resolveNavigation(Astro.request, context)");
    expect(page).toContain("context={context}");
    // La página no conoce a navigation: el índice lista sus documentos con el bloque `index-list` de su cuerpo.
    expect(page).not.toContain("navigation/");
    expect(editor).toContain('label="Volver al documento"');
  });

  it("hands pieces the opaque page context: pages and layouts pass no identities", () => {
    const layouts = ["src/layouts/Layout.astro", "src/layouts/components/LayoutShell.astro", "src/layouts/components/Header.astro"];
    const pages = ["DocumentPage", "EditPage", "NewPage", "PreviewPage"].map(
      (name) => `src/documents/browser/ui/pages/${name}.astro`,
    );

    for (const path of [...layouts, ...pages]) {
      const source = read(path);
      for (const term of ["navigationService", "getNavigation", "navigationBook", "viewer={"]) {
        expect(source, `${path} · ${term}`).not.toContain(term);
      }
    }
    // Los layouts reservan regiones; navigation las ocupa al componerse y los layouts no la importan.
    // Los laterales y sus disparadores en vista angosta son del layout.
    expect(read("src/layouts/components/LayoutShell.astro")).toContain('<SidePanel side="left" context={context} />');
    expect(read("src/layouts/components/LayoutShell.astro")).toContain('<SidePanel side="right" context={context} />');
    expect(read("src/layouts/components/SidePanel.astro")).toContain("<LayoutRegion name={region} context={context} />");
    expect(read("src/layouts/components/Header.astro")).toContain('<SidePanelToggle side="left" />');
    expect(read("src/layouts/components/Header.astro")).toContain('<SidePanelToggle side="right" />');
    expect(read("src/layouts/components/Header.astro")).toContain('<LayoutRegion name="header-bottom" context={context} />');
    // La tabla de contenidos es una pieza de documents en el lateral derecho: los layouts no conocen sus títulos.
    // El pie y el fondo también son regiones: la línea del proyecto y el patrón del tema son lo único fijo.
    expect(read("src/layouts/components/Footer.astro")).toContain('<LayoutRegion name="footer" context={context} />');
    expect(read("src/layouts/components/Footer.astro")).not.toContain("Rendered with");
    expect(read("src/layouts/components/Background.astro")).toContain('<LayoutRegion name="background" context={context} />');
    expect(read("src/layouts/components/LayoutShell.astro")).toContain("<Background context={context} />");
    // El layout reenvía el contexto sin leerlo: cada pieza lo recibe como su único prop.
    expect(read("src/layouts/components/LayoutRegion.astro")).toContain("<Piece context={context} />");
    for (const path of pages) expect(read(path), path).toMatch(/const context: DocumentPageContext = \{\n  nanobookSlug: nanobook\.getSlug\(\),/);
    for (const path of [...layouts, "src/layouts/components/LayoutRegion.astro"]) {
      expect(read(path), path).not.toMatch(/headings|hideToc|documents\/|context\./);
    }
    for (const path of layouts) expect(read(path), path).not.toContain("navigation/");
    expect(read("src/navigation/browser/ui/resolveNavigation.ts")).toContain(
      "app.navigationModule?.resolve(request, context.nanobookSlug) ?? null",
    );
  });

  it("does not make Layout reread a session already required by workspace pages", () => {
    const nanobooksPage = read("src/nanobooks/browser/ui/NanobooksPage.astro");
    const themesPage = read("src/theme/browser/ui/ThemesPage.astro");

    expect(nanobooksPage).toContain("session={session}");
    expect(themesPage).toContain("session={session}");
  });
});
