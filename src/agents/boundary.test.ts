import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
  );

const specifiers = (source: string) =>
  [...source.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g)].map((match) => match[1]);

const production = files(join("src", "agents")).filter(
  (path) => /\.(ts|astro)$/.test(path) && !/\.test\.ts$/.test(path),
);
const posix = (path: string) => relative("src", path).split(sep).join("/");

describe("agents boundaries", () => {
  it("does not import the business modules whose tools it hosts", () => {
    const offenders = production.flatMap((path) =>
      specifiers(readFileSync(path, "utf8"))
        .filter((spec) => spec.startsWith("."))
        .filter((spec) => {
          const target = relative("src", join(path, "..", spec)).split(sep);
          return target[0] === "documents" || target[0] === "nanobooks";
        })
        .map((spec) => `${posix(path)} → ${spec}`),
    );

    expect(offenders).toEqual([]);
  });
});
