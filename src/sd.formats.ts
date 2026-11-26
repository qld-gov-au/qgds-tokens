import { propertyFormatNames } from "style-dictionary/enums";
import { formattedVariables } from "style-dictionary/utils";
import type { FormatFn } from "style-dictionary/types";
import path from "node:path";

export const FORMAT_SCSS_VARIABLES_WITH_USE = "qgds/scss-variables-with-use";

/**
 * Creates a formatter that emits Sass variables from one source file with the specified `@use` statements.
 * @param sourcePath The token source file whose tokens should be emitted.
 * @param useStatements Sass `@use` statements to prepend to the output.
 * @returns A Style Dictionary format function.
 */
export const scssVariablesWithUse =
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

const isSourceToken = (tokenFilePath: string, sourcePath: string): boolean =>
  path.resolve(tokenFilePath) === path.resolve(sourcePath);
