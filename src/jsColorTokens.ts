import type { TransformedToken } from "style-dictionary/types";
import { getFigmaComposedColorOpacity } from "./sd.transforms";

export function getJsPaletteColorTokenName(
  tokenName: string,
  paletteName: string,
): string {
  if (!/^color[A-Z0-9]/.test(tokenName)) {
    throw new Error(
      `Cannot add Palette "${paletteName}" to non-color token "${tokenName}".`,
    );
  }

  const paletteNamePascalCase = paletteName
    .split("-")
    .map((segment) => `${segment[0]?.toUpperCase()}${segment.slice(1)}`)
    .join("");

  return `color${paletteNamePascalCase}${tokenName.slice("color".length)}`;
}

export function getJsColorHex(token: TransformedToken): string {
  const value = token["$value"];
  if (
    typeof value !== "string" ||
    !/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(value)
  ) {
    throw new Error(
      `Token "${token.name}" did not transform to a hexadecimal color.`,
    );
  }

  const opacityPercent = getFigmaComposedColorOpacity(token);
  if (opacityPercent === undefined || opacityPercent === 100) {
    return value;
  }

  const alpha = value.length === 9 ? parseInt(value.slice(7), 16) : 255;
  const adjustedAlpha = Math.round((alpha * opacityPercent) / 100);
  return `${value.slice(0, 7)}${adjustedAlpha.toString(16).padStart(2, "0")}`;
}
