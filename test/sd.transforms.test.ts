import { describe, expect, it } from "@jest/globals";
import type { TransformedToken } from "style-dictionary/types";
import { ScssColorReferenceTransform } from "../src/sd.transforms";

describe("ScssColorReference", () => {
  it("scales a referenced color alpha while preserving the Sass variable reference", () => {
    const token: TransformedToken = {
      name: "color-background-action-disabled",
      path: ["color", "background", "action", "disabled"],
      filePath: "tokens/color/palette.default.tokens.json",
      isSource: true,
      original: {
        $type: "color",
        $value: "{color-brand-neutral-07}",
        $extensions: {
          "com.qld.gov.au.qgds-tokens": {
            figmaComposedColor: { opacityPercent: 10 },
          },
        },
      },
      $type: "color",
      $value: "#ffffff",
      $extensions: {
        "com.qld.gov.au.qgds-tokens": {
          figmaComposedColor: { opacityPercent: 10 },
        },
      },
    };

    expect(ScssColorReferenceTransform.filter?.(token, {})).toBe(true);
    expect(ScssColorReferenceTransform.transform(token, {}, {})).toBe(
      "color.scale($color-brand-neutral-07, $alpha: -90%)",
    );
  });
});
