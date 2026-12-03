import { describe, expect, it } from "@jest/globals";
import type { TransformedToken } from "style-dictionary/types";
import { QGDS_FIGMA_COMPOSED_COLOR_EXTENSION } from "../src/constants";
import {
  getJsColorHex,
  getJsPaletteColorTokenName,
} from "../src/jsColorTokens";

describe("JavaScript color token output", () => {
  it("adds the Palette mode to a camelCase token name", () => {
    expect(getJsPaletteColorTokenName("colorBackgroundSuccess", "bold")).toBe(
      "colorBoldBackgroundSuccess",
    );
    expect(
      getJsPaletteColorTokenName("colorBackgroundSuccess", "qld-gov-legacy"),
    ).toBe("colorQldGovLegacyBackgroundSuccess");
  });

  it("applies composed opacity to hexadecimal alpha", () => {
    expect(getJsColorHex(createToken("#aabbcc", { opacityPercent: 20 }))).toBe(
      "#aabbcc33",
    );
    expect(
      getJsColorHex(createToken("#aabbcc66", { opacityPercent: 50 })),
    ).toBe("#aabbcc33");
  });
});

function createToken(
  value: string,
  composedColor?: { opacityPercent: number },
): TransformedToken {
  const extensions = composedColor
    ? {
        [QGDS_FIGMA_COMPOSED_COLOR_EXTENSION]: {
          figmaComposedColor: composedColor,
        },
      }
    : undefined;

  return {
    name: "colorBackgroundSuccess",
    path: ["color", "background", "success"],
    filePath: "tokens/color/palette.bold.tokens.json",
    isSource: true,
    original: { $type: "color", $value: value },
    $type: "color",
    $value: value,
    ...(extensions ? { $extensions: extensions } : {}),
  };
}
