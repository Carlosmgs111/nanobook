import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );

const specifiers = (source: string) =>
  [...source.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map((match) => match[1]);

const posix = (path: string) => relative("src", path).split(sep).join("/");

// Las raíces de composición: quitar navigation de la aplicación es quitarla de aquí.
const compositionRoots = [
  "application/server/Application.ts",
  "documents/browser/infraestructure/renderer/WorkerMarkdownRenderer/worker-entry.ts",
];

describe("navigation boundaries", () => {
  it("is optional: only the composition roots import it", () => {
    const offenders = files("src")
      .filter((path) => /\.(ts|astro)$/.test(path) && !/\.test\.ts$/.test(path))
      .filter((path) => !posix(path).startsWith("navigation/") && !compositionRoots.includes(posix(path)))
      .flatMap((path) =>
        specifiers(readFileSync(path, "utf8"))
          .filter((spec) => spec.startsWith(".") && posix(join(path, "..", spec)).startsWith("navigation/"))
          .map((spec) => `${posix(path)} → ${spec}`),
      );

    expect(offenders).toEqual([]);
  });
});
