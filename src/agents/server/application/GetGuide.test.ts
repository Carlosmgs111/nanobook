import { describe, expect, it, vi } from "vitest";
import { GetGuide } from "./GetGuide";

const guides = [
  { topic: "documents", summary: "Estructura de un nanobook.", content: "# Documentos" },
  { topic: "price-chart", summary: "Bloque de precios.", content: "# Precios" },
];
const reader = {
  register: vi.fn(),
  list: () => guides.map(({ topic, summary }) => ({ topic, summary })),
  find: (topic: string) => guides.find((guide) => guide.topic === topic),
};

describe("GetGuide", () => {
  it("returns the content of a known topic", () => {
    expect(new GetGuide(reader).execute("price-chart")).toBe("# Precios");
  });

  it("returns the index when no topic is given", () => {
    expect(new GetGuide(reader).execute()).toBe(
      "Guías disponibles:\n- documents: Estructura de un nanobook.\n- price-chart: Bloque de precios.",
    );
  });

  it("flags an unknown topic and lists the available ones", () => {
    const text = new GetGuide(reader).execute("nope");

    expect(text.startsWith('No existe la guía "nope". Guías disponibles:')).toBe(true);
    expect(text).toContain("- documents:");
  });
});
