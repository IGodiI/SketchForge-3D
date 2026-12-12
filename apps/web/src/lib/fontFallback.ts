import type { FontData } from "three/examples/jsm/loaders/FontLoader.js";

/** Adds Cyrillic letters from another font to a font that has none (all fonts here use 1000 units per em). */
export function withCyrillic(base: unknown, fallback: unknown): FontData {
  const baseData = base as FontData;
  const extra = Object.fromEntries(
    Object.entries((fallback as FontData).glyphs).filter(([character]) => character >= "\u0400" && character <= "\u04ff"),
  );
  return { ...baseData, glyphs: { ...extra, ...baseData.glyphs } };
}
