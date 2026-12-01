import path from "node:path";
import type { TransformedToken } from "style-dictionary/types";
import { QGDS_FIGMA_COMPOSED_COLOR_EXTENSION } from "./constants";
import {
  applyFigmaComposedColorOpacity,
  getFigmaComposedColorOpacity,
} from "./sd.transforms";
import { isRecord, isReference } from "./utils";

/**
 * Produces a DTCG token while retaining Theme aliases and resolving Base aliases.
 */
export function getJsonColorToken(
  token: TransformedToken,
  dictionaryTokens: TransformedToken[],
  baseSourcePath: string,
): Record<string, unknown> {
  const originalValue = token.original["$value"];
  const opacityPercent = getFigmaComposedColorOpacity(token);
  // Style Dictionary resolves references in $value, so use the original alias to decide whether to retain it.
  const referenceTarget = isReference(originalValue)
    ? dictionaryTokens.find(
        (candidate) =>
          candidate.path.join(".") === originalValue.slice(1, -1).trim(),
      )
    : undefined;

  if (isReference(originalValue) && !referenceTarget) {
    throw new Error(
      `Token "${token.name}" references a missing token "${originalValue.slice(1, -1).trim()}".`,
    );
  }

  const preserveReference =
    isReference(originalValue) &&
    opacityPercent === undefined &&
    referenceTarget !== undefined &&
    !isSourceToken(referenceTarget.filePath, baseSourcePath);
  const resolvedValue = token["$value"];

  if (!preserveReference && resolvedValue === undefined) {
    throw new Error(`Token "${token.name}" has no resolved value.`);
  }

  const outputToken: Record<string, unknown> = {
    ...token.original,
    $value: preserveReference
      ? originalValue
      : applyFigmaComposedColorOpacity(token, resolvedValue),
  };
  // Style Dictionary adds this reference-path helper; it is not part of the DTCG token.
  delete outputToken["key"];

  if (opacityPercent !== undefined) {
    removeComposedColorExtension(outputToken);
  }

  return outputToken;
}

// Opacity is now part of the resolved color value, so the QGDS instruction is no longer needed.
function removeComposedColorExtension(token: Record<string, unknown>): void {
  const extensions = token["$extensions"];
  if (!isRecord(extensions)) {
    return;
  }

  const remainingExtensions = Object.fromEntries(
    Object.entries(extensions).filter(
      ([key]) => key !== QGDS_FIGMA_COMPOSED_COLOR_EXTENSION,
    ),
  );
  if (Object.keys(remainingExtensions).length === 0) {
    delete token["$extensions"];
  } else {
    token["$extensions"] = remainingExtensions;
  }
}

const isSourceToken = (tokenFilePath: string, sourcePath: string): boolean =>
  path.resolve(tokenFilePath) === path.resolve(sourcePath);
