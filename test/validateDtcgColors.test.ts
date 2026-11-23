import { describe, expect, it } from "@jest/globals";
import { validateDtcgColorDocuments } from "../src/validateDtcgColors";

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
      fileName: "theme-light.tokens.json",
      document: { "color-brand": color("{color-blue}") },
    },
    {
      fileName: "theme-dark.tokens.json",
      document: { "color-brand": color("{color-blue}") },
    },
    {
      fileName: "palette-default.tokens.json",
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
      fileName: "palette-soft.tokens.json",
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

describe("validateDtcgColorDocuments", () => {
  it("validates tokens and resolves references across every mode combination", () => {
    expect(validateDtcgColorDocuments(validFiles())).toEqual({
      fileCount: 5,
      tokenCount: 5,
      modeCombinationCount: 4,
    });
  });

  it("rejects unresolved references, cycles, and cross-collection name collisions", () => {
    const unresolved = validFiles();
    unresolved[1]!.document = { "color-brand": color("{color-missing}") };
    expect(() => validateDtcgColorDocuments(unresolved)).toThrow(
      /reference "color-missing" does not resolve/,
    );

    const cyclic = validFiles();
    cyclic[1]!.document = { "color-brand": color("{color-action}") };
    cyclic[3]!.document = { "color-action": color("{color-brand}") };
    expect(() => validateDtcgColorDocuments(cyclic)).toThrow(
      /Alias cycle detected/,
    );

    const collision = validFiles();
    collision[1]!.document = { "color-blue": color("{color-blue}") };
    expect(() => validateDtcgColorDocuments(collision)).toThrow(
      /token name collides/,
    );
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
    expect(() => validateDtcgColorDocuments(invalid)).toThrow(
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
    expect(() => validateDtcgColorDocuments(invalidValues)).toThrow(
      /sRGB components|alpha must|hex must|opacityPercent/,
    );
  });
});
