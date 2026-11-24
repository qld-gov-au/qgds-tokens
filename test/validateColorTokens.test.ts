import { describe, expect, it } from "@jest/globals";
import { validateColorTokens } from "../src/validateColorTokens";

function color(value: string | Record<string, unknown>) {
  return { $type: "color", $value: value };
}

function validFiles(): { fileName: string; document: unknown }[] {
  return [
    {
      fileName: "base.tokens.json",
      document: {
        "color-blue": color({
          colorSpace: "srgb",
          components: [0, 0, 1],
          alpha: 1,
          hex: "#0000FF",
        }),
      },
    },
    {
      fileName: "theme.light.tokens.json",
      document: { "color-brand": color("{color-blue}") },
    },
    {
      fileName: "theme.dark.tokens.json",
      document: { "color-brand": color("{color-blue}") },
    },
    {
      fileName: "palette.default.tokens.json",
      document: {
        "color-action": {
          ...color("{color-brand}"),
          $extensions: {
            "com.qld.gov.au.qgds-tokens": {
              figmaComposedColor: { opacityPercent: 50 },
            },
          },
        },
      },
    },
    {
      fileName: "palette.soft.tokens.json",
      document: {
        "color-action": {
          ...color("{color-brand}"),
          $extensions: {
            "com.qld.gov.au.qgds-tokens": {
              figmaComposedColor: { opacityPercent: 25 },
            },
          },
        },
      },
    },
  ];
}

describe("validateColorTokens", () => {
  it("validates tokens and resolves references across every mode combination", () => {
    expect(validateColorTokens(validFiles())).toEqual({
      fileCount: 5,
      tokenCount: 5,
      modeCombinationCount: 4,
    });
  });

  it("validates extended Theme files as separate Theme variants", () => {
    const files = validFiles();
    files.push(
      {
        fileName: "theme.brand-theme.light.tokens.json",
        document: { "color-brand": color("{color-blue}") },
      },
      {
        fileName: "theme.brand-theme.dark.tokens.json",
        document: { "color-brand": color("{color-blue}") },
      },
    );

    expect(validateColorTokens(files)).toEqual({
      fileCount: 7,
      tokenCount: 7,
      modeCombinationCount: 8,
    });
  });

  it("rejects unresolved references, cycles, and cross-collection name collisions", () => {
    const unresolved = validFiles();
    unresolved[1]!.document = { "color-brand": color("{color-missing}") };
    expect(() => validateColorTokens(unresolved)).toThrow(
      /reference "color-missing" does not resolve/,
    );

    const cyclic = validFiles();
    cyclic[1]!.document = { "color-brand": color("{color-action}") };
    cyclic[3]!.document = { "color-action": color("{color-brand}") };
    expect(() => validateColorTokens(cyclic)).toThrow(/Alias cycle detected/);

    const collision = validFiles();
    collision[1]!.document = { "color-blue": color("{color-blue}") };
    expect(() => validateColorTokens(collision)).toThrow(/token name collides/);
  });

  it("rejects invalid mode coverage, color values, extensions, and prefixed names", () => {
    const invalid = validFiles();
    invalid[1]!.document = {
      "qgds-color-brand": {
        $type: "color",
        $value: {
          colorSpace: "srgb",
          components: [0, 0, 2],
          alpha: 2,
          hex: "#000",
        },
        $extensions: {
          "com.qld.gov.au.qgds-tokens": {
            figmaComposedColor: { opacityPercent: 101 },
          },
        },
      },
    };
    invalid.splice(2, 1);
    expect(() => validateColorTokens(invalid)).toThrow(
      /token name is not a normalized DTCG name|token names differ|Expected at least one Theme mode/,
    );

    const invalidValues = validFiles();
    invalidValues[0]!.document = {
      "color-blue": {
        $type: "color",
        $value: {
          colorSpace: "srgb",
          components: [0, 0, 2],
          alpha: 2,
          hex: "#000",
        },
        $extensions: {
          "com.qld.gov.au.qgds-tokens": {
            figmaComposedColor: { opacityPercent: 101 },
          },
        },
      },
    };
    expect(() => validateColorTokens(invalidValues)).toThrow(
      /sRGB components|alpha must|hex must|opacityPercent/,
    );
  });
});
