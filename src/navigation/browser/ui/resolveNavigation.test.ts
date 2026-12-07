import { beforeEach, describe, expect, it, vi } from "vitest";

const { getApp } = vi.hoisted(() => ({ getApp: vi.fn() }));
vi.mock("../../../application/server/Application", () => ({ getApp }));

import { resolveNavigation } from "./resolveNavigation";

describe("resolveNavigation", () => {
  beforeEach(() => getApp.mockReset());

  it("asks the composed module with the book of the route", async () => {
    const resolved = { book: { name: "Libro" }, service: {} };
    const resolve = vi.fn(async () => resolved);
    getApp.mockResolvedValue({ navigationModule: { resolve } });
    const request = new Request("http://localhost/n/libro");

    expect(await resolveNavigation(request, { nanobookSlug: "libro" })).toBe(resolved);
    expect(resolve).toHaveBeenCalledWith(request, "libro");
  });

  it("resolves to no navigation when the application does not compose the module", async () => {
    getApp.mockResolvedValue({ navigationModule: null });

    expect(await resolveNavigation(new Request("http://localhost/n/libro"), { nanobookSlug: "libro" })).toBeNull();
  });
});
