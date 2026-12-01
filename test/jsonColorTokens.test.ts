import { describe, expect, it } from "@jest/globals";
import type { TransformedToken } from "style-dictionary/types";
import { QGDS_FIGMA_COMPOSED_COLOR_EXTENSION } from "../src/constants";
import {
  addPaletteToJsonColorToken,
  getJsonColorToken,
} from "../src/jsonColorTokens";

const BASE_SOURCE_PATH = "tokens/color/base.tokens.json";
const COLOR_VALUE = {
  colorSpace: "srgb",
  components: [1, 1, 1],
  alpha: 1,
  hex: "#ffffff",
};

describe("getJsonColorToken", () => {
  it("resolves Base references but keeps Theme references", () => {
    const baseToken = createToken(
      "color-base",
      "tokens/color/base.tokens.json",
      "color-base",
      COLOR_VALUE,
    );
    const baseAlias = createToken(
      "color-theme-base-alias",
      "tokens/color/theme.light.tokens.json",
      "{color-base}",
      COLOR_VALUE,
    );
    const themeToken = createToken(
      "color-theme",
      "tokens/color/theme.light.tokens.json",
      "color-theme",
      COLOR_VALUE,
    );
    const themeAlias = createToken(
      "color-palette-alias",
      "tokens/color/palette.default.tokens.json",
      "{color-theme}",
      COLOR_VALUE,
    );
    const dictionaryTokens = [baseToken, baseAlias, themeToken, themeAlias];

    const baseAliasOutput = getJsonColorToken(
      baseAlias,
      dictionaryTokens,
      BASE_SOURCE_PATH,
    );
    expect(baseAliasOutput["$value"]).toEqual(COLOR_VALUE);
    expect(baseAliasOutput["$type"]).toBeUndefined();
    expect(
      getJsonColorToken(baseAlias, dictionaryTokens, BASE_SOURCE_PATH)["key"],
    ).toBeUndefined();
    expect(
      getJsonColorToken(themeAlias, dictionaryTokens, BASE_SOURCE_PATH)[
        "$value"
      ],
    ).toBe("{color-theme}");
  });

  it("resolves composed references, applies opacity, and removes its extension", () => {
    const composedExtension = {
      figmaComposedColor: { opacityPercent: 10 },
    };
    const themeToken = createToken(
      "color-theme",
      "tokens/color/theme.light.tokens.json",
      "color-theme",
      COLOR_VALUE,
    );
    const composedToken = createToken(
      "color-palette-composed",
      "tokens/color/palette.default.tokens.json",
      "{color-theme}",
      COLOR_VALUE,
      {
        [QGDS_FIGMA_COMPOSED_COLOR_EXTENSION]: composedExtension,
        "com.example.metadata": { source: "figma" },
      },
    );

    const output = getJsonColorToken(
      composedToken,
      [themeToken, composedToken],
      BASE_SOURCE_PATH,
    );

    expect(output["$value"]).toEqual({ ...COLOR_VALUE, alpha: 0.1 });
    expect(output["$extensions"]).toEqual({
      "com.example.metadata": { source: "figma" },
    });
  });
});

describe("addPaletteToJsonColorToken", () => {
  it("adds the Palette mode to the token name and same-Palette references", () => {
    const paletteTokenNames = new Set([
      "color-background-success",
      "color-background-success-hover",
    ]);

    expect(
      addPaletteToJsonColorToken(
        "color-background-success",
        { $value: { hex: "#ffffff" } },
        "intense",
        paletteTokenNames,
      ),
    ).toEqual({
      name: "color-intense-background-success",
      token: { $value: { hex: "#ffffff" } },
    });

    expect(
      addPaletteToJsonColorToken(
        "color-background-success-hover",
        { $value: "{color-background-success}" },
        "intense",
        paletteTokenNames,
      ),
    ).toEqual({
      name: "color-intense-background-success-hover",
      token: { $value: "{color-intense-background-success}" },
    });
  });

  it("leaves references to Theme tokens unchanged", () => {
    expect(
      addPaletteToJsonColorToken(
        "color-background-success",
        { $value: "{color-brand-success}" },
        "intense",
        new Set(["color-background-success"]),
      ),
    ).toEqual({
      name: "color-intense-background-success",
      token: { $value: "{color-brand-success}" },
    });
  });
});

function createToken(
  name: string,
  filePath: string,
  originalValue: unknown,
  resolvedValue: unknown,
  extensions?: Record<string, unknown>,
): TransformedToken {
  const tokenPath = [name];
  const original: Record<string, unknown> = {
    $type: "color",
    $value: originalValue,
    key: `{${name}}`,
  };
  if (extensions) {
    original["$extensions"] = extensions;
  }

  return {
    name,
    path: tokenPath,
    filePath,
    isSource: true,
    original,
    $type: "color",
    $value: resolvedValue,
    ...(extensions ? { $extensions: extensions } : {}),
  };
}
