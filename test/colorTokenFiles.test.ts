import { describe, expect, it } from "@jest/globals";
import { categorizeColorTokenFiles } from "../src/colorTokenFiles";

describe("categorizeColorTokenFiles", () => {
  it("supports arbitrary modes and Theme extensions", () => {
    const files = categorizeColorTokenFiles([
      "theme.qld-gov-legacy.high-contrast.tokens.json",
      "palette.high-contrast.tokens.json",
      "base.tokens.json",
      "theme.dark.tokens.json",
      "palette.custom-palette.tokens.json",
      "theme.light.tokens.json",
    ]);

    expect(files).toEqual({
      base: "base.tokens.json",
      themes: [
        { fileName: "theme.dark.tokens.json", mode: "dark" },
        { fileName: "theme.light.tokens.json", mode: "light" },
        {
          fileName: "theme.qld-gov-legacy.high-contrast.tokens.json",
          extension: "qld-gov-legacy",
          mode: "high-contrast",
        },
      ],
      palettes: [
        {
          fileName: "palette.custom-palette.tokens.json",
          mode: "custom-palette",
        },
        {
          fileName: "palette.high-contrast.tokens.json",
          mode: "high-contrast",
        },
      ],
    });
  });

  it("ignores files from other token categories", () => {
    expect(
      categorizeColorTokenFiles([
        "typography.tokens.json",
        "base.tokens.json",
        "theme.dark.tokens.json",
        "palette.custom.tokens.json",
      ]).palettes,
    ).toEqual([{ fileName: "palette.custom.tokens.json", mode: "custom" }]);
  });

  it("rejects malformed supported filenames and missing categories", () => {
    expect(() =>
      categorizeColorTokenFiles([
        "base.tokens.json",
        "theme..tokens.json",
        "palette.custom.tokens.json",
      ]),
    ).toThrow('Unsupported Theme color token filename "theme..tokens.json".');

    expect(() =>
      categorizeColorTokenFiles(["base.tokens.json", "theme.dark.tokens.json"]),
    ).toThrow("No supported Palette color token files were found.");
  });

  it("rejects the reserved default Theme extension folder", () => {
    expect(() =>
      categorizeColorTokenFiles([
        "base.tokens.json",
        "theme.dark.tokens.json",
        "theme.default.dark.tokens.json",
        "palette.custom.tokens.json",
      ]),
    ).toThrow(
      'Theme extension "default" is reserved for the root Theme output directory.',
    );
  });
});
