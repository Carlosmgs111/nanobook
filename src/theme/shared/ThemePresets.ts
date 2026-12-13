export function coverValues(cover: "book" | "square" | "rounded") {
  if (cover === "book") return { radius: "3px 9px 9px 3px", spine: "12px" };
  if (cover === "rounded") return { radius: "14px", spine: "0px" };
  return { radius: "0px", spine: "0px" };
}

export type ThemePattern = "none" | "grid" | "texture" | "stripes" | "hatch";

export type ThemePatternScale = "fine" | "regular" | "coarse";
export type ThemePatternContrast = "subtle" | "balanced" | "strong";

export function patternStep(scale: ThemePatternScale) {
  return { fine: "12px", regular: "20px", coarse: "32px" }[scale];
}

export function patternContrast(contrast: ThemePatternContrast) {
  return { subtle: "4%", balanced: "8%", strong: "14%" }[contrast];
}

export function patternValues(
  pattern: ThemePattern,
  scale: ThemePatternScale,
  contrast: ThemePatternContrast,
) {
  return {
    image: patternImage(pattern),
    step: patternStep(scale),
    contrast: patternContrast(contrast),
  };
}

/** Global pattern primitive. Components opt into this image and its shared scale/color. */
export function patternImage(pattern: ThemePattern) {
  if (pattern === "none") return "none";
  const color = "color-mix(in srgb, var(--theme-text) var(--theme-decoration-pattern-contrast), transparent)";
  const step = "var(--theme-decoration-pattern-step)";
  if (pattern === "grid") {
    return `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`;
  }
  if (pattern === "stripes") {
    return `repeating-linear-gradient(135deg, ${color} 0 1px, transparent 1px ${step})`;
  }
  return `repeating-linear-gradient(45deg, ${color} 0 1px, transparent 1px ${step})`;
}

export function shadowValue(shadow: "flat" | "offset" | "soft") {
  if (shadow === "offset") return "12px 12px 0 var(--theme-border-subtle)";
  if (shadow === "soft")
    return "0 10px 28px color-mix(in srgb, var(--theme-text) 14%, transparent)";
  return "none";
}

export function rhythmValues(rhythm: "compact" | "balanced" | "airy") {
  return {
    compact: { lineHeight: "1.55", headingScale: "0.95" },
    balanced: { lineHeight: "1.75", headingScale: "1" },
    airy: { lineHeight: "1.9", headingScale: "1.08" },
  }[rhythm];
}

export function densityValues(density: "compact" | "comfortable" | "relaxed") {
  return {
    compact: { contentGap: "1rem", inline: "0.5rem", block: "0.75rem", section: "1.5rem" },
    comfortable: { contentGap: "1.5rem", inline: "0.75rem", block: "1rem", section: "2rem" },
    relaxed: { contentGap: "2rem", inline: "1rem", block: "1.25rem", section: "2.5rem" },
  }[density];
}
