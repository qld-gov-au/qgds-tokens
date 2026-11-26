import { getParentFolderFromFilePath } from "./utils";
import path from "path";
import type { Transform } from "style-dictionary/types";
import { isReference, isFigmaColorTokenValue } from "./utils";
import { isRecord } from "./utils";
import { QGDS_FIGMA_COMPOSED_COLOR_EXTENSION } from "./constants";

export const ScssColorReference: Transform = {
  type: "value",
  name: "qgds/scss-color-reference",
  transitive: true,
  filter: (token) =>
    token.$type === "color" &&
    typeof token.original["$value"] === "string" &&
    isReference(token.original["$value"]),
  transform: (token) => {
    const extensions = token["$extensions"];
    const originalValue = token.original["$value"];
    const reference = originalValue.slice(1, -1);
    if (extensions !== undefined && !isRecord(extensions)) {
      throw new Error(`Token "${token.name}" has invalid $extensions.`);
    }
    const qgdsExtension = extensions?.[QGDS_FIGMA_COMPOSED_COLOR_EXTENSION];
    if (qgdsExtension !== undefined && !isRecord(qgdsExtension)) {
      throw new Error(`Token "${token.name}" has an invalid QGDS extension.`);
    }
    const composedColor = isRecord(qgdsExtension)
      ? qgdsExtension["figmaComposedColor"]
      : undefined;
    if (composedColor === undefined) {
      return `$${reference}`;
    }
    if (!isRecord(composedColor)) {
      throw new Error(
        `Token "${token.name}" has an invalid figmaComposedColor extension.`,
      );
    }

    const opacityPercent = composedColor["opacityPercent"];
    if (
      typeof opacityPercent !== "number" ||
      !Number.isFinite(opacityPercent) ||
      opacityPercent < 0 ||
      opacityPercent > 100
    ) {
      throw new Error(
        `Token "${token.name}" has an invalid composed-color opacity percentage.`,
      );
    }
    if (opacityPercent === 100) {
      return `$${reference}`;
    }
    if (opacityPercent === 0) {
      return "transparent";
    }
    return `color.scale($${reference}, $alpha: -${100 - opacityPercent}%)`;
  },
};
