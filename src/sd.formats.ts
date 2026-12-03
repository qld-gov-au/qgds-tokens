import { propertyFormatNames } from "style-dictionary/enums";
import { formattedVariables } from "style-dictionary/utils";
import type { FormatFn, TransformedToken } from "style-dictionary/types";
import path from "node:path";
import { getFigmaComposedColorOpacity } from "./sd.transforms";
import { isReference } from "./utils";
import { getJsonColorToken } from "./jsonColorTokens";
import { getJsColorHex, getJsPaletteColorTokenName } from "./jsColorTokens";

export const FORMAT_SCSS_VARIABLES_WITH_USE = "qgds/scss-variables-with-use";
export const FORMAT_CSS_COLOR_VARIABLES = "qgds/css-color-variables";
export const FORMAT_JSON_COLOR_TOKENS = "qgds/json-color-tokens";
export const FORMAT_MJS_COLOR_TOKENS = "qgds/mjs-color-tokens";

/**
 * Creates a formatter that emits DTCG tokens from one source file.
 * @param sourcePath The token source file whose tokens should be emitted.
 * @returns A Style Dictionary format function.
 */
export const jsonColorTokensFormat =
  (sourcePath: string, baseSourcePath: string): FormatFn =>
  ({ dictionary }) => {
    const sourceTokens = dictionary.allTokens.filter((token) =>
      isSourceToken(token.filePath, sourcePath),
    );
    const tokens = Object.fromEntries(
      sourceTokens.map((token) => [
        token.name,
        getJsonColorToken(token, dictionary.allTokens, baseSourcePath),
      ]),
    );

    return `${JSON.stringify(tokens, null, 2)}\n`;
  };

/**
 * Creates a formatter that emits resolved JavaScript color values from one source file.
 * @param sourcePath The token source file whose tokens should be emitted.
 * @param paletteName Optional Palette mode to include in exported token names.
 * @returns A Style Dictionary format function.
 */
export const mjsColorTokensFormat =
  (sourcePath: string, paletteName?: string): FormatFn =>
  ({ dictionary }) => {
    const sourceTokens = dictionary.allTokens.filter((token) =>
      isSourceToken(token.filePath, sourcePath),
    );
    const tokens: Record<string, string> = {};

    for (const token of sourceTokens) {
      const name = paletteName
        ? getJsPaletteColorTokenName(token.name, paletteName)
        : token.name;
      if (Object.hasOwn(tokens, name)) {
        throw new Error(
          `JavaScript output contains duplicate token "${name}".`,
        );
      }
      tokens[name] = getJsColorHex(token);
    }

    return `${JSON.stringify(tokens, null, 2)}\n`;
  };

/**
 * Creates a formatter that emits Sass variables from one source file with the specified `@use` statements.
 * @param sourcePath The token source file whose tokens should be emitted.
 * @param useStatements Sass `@use` statements to prepend to the output.
 * @returns A Style Dictionary format function.
 */
export const scssVariablesWithUseFormat =
  (sourcePath: string, useStatements: string[]): FormatFn =>
  ({ dictionary, options }) => {
    const fileDictionary = {
      ...dictionary,
      allTokens: dictionary.allTokens.filter((token) =>
        isSourceToken(token.filePath, sourcePath),
      ),
    };
    const variables = formattedVariables({
      format: propertyFormatNames.sass,
      dictionary: fileDictionary,
      outputReferences: false,
      formatting: options.formatting,
      usesDtcg: true,
      sort: options.sort,
    });
    return `${[...useStatements, "", variables].join("\n")}\n`;
  };

/**
 * Creates a formatter that emits CSS variables from one token source file.
 * Base references are resolved, while references to other collections remain CSS variables.
 * @param sourcePath The token source file whose tokens should be emitted.
 * @param baseSourcePath The Base token source file, whose references should be resolved.
 * @returns A Style Dictionary format function.
 */
export const cssColorVariablesFormat =
  (sourcePath: string, baseSourcePath: string): FormatFn =>
  ({ dictionary, options }) => {
    const allTokens = dictionary.allTokens;
    const sourceTokens = allTokens.filter((token) =>
      isSourceToken(token.filePath, sourcePath),
    );
    const getReferenceTarget = (
      token: TransformedToken,
    ): TransformedToken | undefined => {
      const originalValue = token.original["$value"];
      if (!isReference(originalValue)) {
        return undefined;
      }

      const referencePath = originalValue.slice(1, -1).trim();
      const target = allTokens.find(
        (candidate) => candidate.path.join(".") === referencePath,
      );
      if (!target) {
        throw new Error(
          `Token "${token.name}" references missing token "${referencePath}".`,
        );
      }
      return target;
    };

    const cssTokens = sourceTokens.map((token) => {
      const referenceTarget = getReferenceTarget(token);
      const opacityPercent = getFigmaComposedColorOpacity(token);
      if (
        !referenceTarget ||
        opacityPercent === undefined ||
        opacityPercent === 100
      ) {
        return token;
      }
      if (opacityPercent === 0) {
        return { ...token, value: "transparent", $value: "transparent" };
      }

      const colorReference = isSourceToken(
        referenceTarget.filePath,
        baseSourcePath,
      )
        ? token.value
        : `var(--${referenceTarget.name})`;
      if (typeof colorReference !== "string") {
        throw new Error(
          `Token "${token.name}" does not resolve to a CSS color value.`,
        );
      }
      const value = `color-mix(in srgb, ${colorReference} ${opacityPercent}%, transparent)`;
      return { ...token, value, $value: value };
    });

    const fileDictionary = { ...dictionary, allTokens: cssTokens };
    const variables = formattedVariables({
      format: propertyFormatNames.css,
      dictionary: fileDictionary,
      outputReferences: (token) => {
        const referenceTarget = getReferenceTarget(token);
        if (
          !referenceTarget ||
          isSourceToken(referenceTarget.filePath, baseSourcePath)
        ) {
          return false;
        }
        const opacityPercent = getFigmaComposedColorOpacity(token);
        return opacityPercent === undefined || opacityPercent === 100;
      },
      formatting: options.formatting,
      usesDtcg: true,
      sort: options.sort,
    });
    return `${variables}\n`;
  };

const isSourceToken = (tokenFilePath: string, sourcePath: string): boolean =>
  path.resolve(tokenFilePath) === path.resolve(sourcePath);
