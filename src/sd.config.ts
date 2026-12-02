import type { Config } from "style-dictionary";
import { formats } from "style-dictionary/enums";
import { DIST_DIR, TOKENS_DIR } from "./constants";
import type { LogConfig } from "style-dictionary/types";
import {
  FORMAT_CSS_COLOR_VARIABLES,
  FORMAT_JSON_COLOR_TOKENS,
  FORMAT_MJS_COLOR_TOKENS,
  FORMAT_SCSS_VARIABLES_WITH_USE,
  cssColorVariablesFormat,
  jsonColorTokensFormat,
  mjsColorTokensFormat,
  scssVariablesWithUseFormat,
} from "./sd.formats";

const DIST_DIR_SCSS_COLOR = `${DIST_DIR}/scss/color`;
const TOKENS_DIR_COLOR = `${TOKENS_DIR}/color`;
const logConfig: LogConfig = {
  warnings: "warn", // 'warn' | 'error' | 'disabled'
  verbosity: "verbose", // 'default' | 'silent' | 'verbose'
  errors: {
    brokenReferences: "throw", // 'throw' | 'console'
  },
};
const cssLogConfig: LogConfig = { ...logConfig, verbosity: "silent" };
const sourcePathColorBase = `${TOKENS_DIR_COLOR}/base.tokens.json`;
const sourcePathColorTheme = (themeMode: string, themeExtension?: string) =>
  `${TOKENS_DIR_COLOR}/theme.${themeExtension ? `${themeExtension}.` : ""}${themeMode}.tokens.json`;
const buildPathColorTheme = (themeMode: string, themeExtension?: string) =>
  `${DIST_DIR_SCSS_COLOR}/${themeExtension ?? "default"}/${themeMode}/`;

export const baseColorConfig: Config = {
  source: [sourcePathColorBase],
  platforms: {
    scss: {
      transformGroup: "custom/scss",
      buildPath: DIST_DIR_SCSS_COLOR,
      files: [
        {
          destination: "base.scss",
          format: formats.scssVariables,
        },
      ],
    },
  },
  log: logConfig,
};

/**
 * @param {string} themeMode The name of the theme mode eg "light, dark, high-contrast".
 * @param {string} [themeExtension] The name of the theme extended collection eg "qld-gov-legacy" (optional).
 * @returns {Config} a Style Dictionary Config object which outputs color theme files.
 */
export function getThemeColorsConfig(
  themeMode: string,
  themeExtension?: string,
): Config {
  const themeSrc = sourcePathColorTheme(themeMode, themeExtension);

  return {
    source: [sourcePathColorBase, themeSrc],
    hooks: {
      formats: {
        [FORMAT_SCSS_VARIABLES_WITH_USE]: scssVariablesWithUseFormat(themeSrc, [
          '@use "../../base" as *;',
        ]),
      },
    },
    platforms: {
      scss: {
        transformGroup: "custom/scss",
        buildPath: buildPathColorTheme(themeMode, themeExtension),
        files: [
          {
            destination: "theme.scss",
            format: FORMAT_SCSS_VARIABLES_WITH_USE,
          },
        ],
      },
    },
    log: logConfig,
  };
}

/**
 * @param {string} themeMode The Theme mode to emit.
 * @param {string} [themeExtension] The Theme extension to use (optional).
 * @returns {Config} A Style Dictionary config that emits CSS Theme variables.
 */
export function getCssThemeColorsConfig(
  themeMode: string,
  themeExtension?: string,
): Config {
  const themeSrc = sourcePathColorTheme(themeMode, themeExtension);

  return {
    source: [sourcePathColorBase, themeSrc],
    hooks: {
      formats: {
        [FORMAT_CSS_COLOR_VARIABLES]: cssColorVariablesFormat(
          themeSrc,
          sourcePathColorBase,
        ),
      },
    },
    platforms: {
      css: {
        transformGroup: "custom/css",
        prefix: "qgds",
        files: [
          {
            format: FORMAT_CSS_COLOR_VARIABLES,
          },
        ],
      },
    },
    log: cssLogConfig,
  };
}

/**
 * @param {string} paletteMode The name of the palette mode eg "bold, deep, default, muted, soft".
 * @param {string} themeMode The name of the theme mode eg "light, dark, high-contrast".
 * @param {string} [themeExtension] The name of the theme extended collection (optional).
 * @returns {Config} a Style Dictionary Config object which outputs one Palette mode.
 */
export function getPaletteColorsConfig(
  paletteMode: string,
  themeMode: string,
  themeExtension?: string,
): Config {
  const paletteSrc = `${TOKENS_DIR_COLOR}/palette.${paletteMode}.tokens.json`;
  const useStatements = [
    '@use "../../base" as *;',
    '@use "./theme" as *;',
    '@use "sass:color";',
  ];

  return {
    source: [
      sourcePathColorBase,
      sourcePathColorTheme(themeMode, themeExtension),
      paletteSrc,
    ],
    hooks: {
      formats: {
        [FORMAT_SCSS_VARIABLES_WITH_USE]: scssVariablesWithUseFormat(
          paletteSrc,
          useStatements,
        ),
      },
    },
    platforms: {
      scss: {
        transformGroup: "custom/scss",
        buildPath: buildPathColorTheme(themeMode, themeExtension),
        files: [
          {
            destination: `palette-${paletteMode}.scss`,
            format: FORMAT_SCSS_VARIABLES_WITH_USE,
          },
        ],
      },
    },
    log: logConfig,
  };
}

/**
 * @param {string} paletteMode The Palette mode to emit.
 * @param {string} themeMode The Theme mode used to resolve Palette references.
 * @param {string} [themeExtension] The Theme extension to use (optional).
 * @returns {Config} A Style Dictionary config that emits CSS Palette variables.
 */
export function getCssPaletteColorsConfig(
  paletteMode: string,
  themeMode: string,
  themeExtension?: string,
): Config {
  const themeSrc = sourcePathColorTheme(themeMode, themeExtension);
  const paletteSrc = `${TOKENS_DIR_COLOR}/palette.${paletteMode}.tokens.json`;

  return {
    source: [sourcePathColorBase, themeSrc, paletteSrc],
    hooks: {
      formats: {
        [FORMAT_CSS_COLOR_VARIABLES]: cssColorVariablesFormat(
          paletteSrc,
          sourcePathColorBase,
        ),
      },
    },
    platforms: {
      css: {
        transformGroup: "custom/css",
        prefix: "qgds",
        files: [
          {
            format: FORMAT_CSS_COLOR_VARIABLES,
          },
        ],
      },
    },
    log: cssLogConfig,
  };
}

/**
 * @param sourceFiles Token source files needed to resolve this output.
 * @param outputSourceFile The source file whose tokens should be emitted.
 * @returns A Style Dictionary config that emits resolved DTCG JSON tokens.
 */
export function getJsonColorTokensConfig(
  sourceFiles: string[],
  outputSourceFile: string,
  baseSourceFile: string,
): Config {
  const outputSourcePath = `${TOKENS_DIR_COLOR}/${outputSourceFile}`;
  const baseSourcePath = `${TOKENS_DIR_COLOR}/${baseSourceFile}`;

  return {
    source: sourceFiles.map(
      (sourceFile) => `${TOKENS_DIR_COLOR}/${sourceFile}`,
    ),
    hooks: {
      formats: {
        [FORMAT_JSON_COLOR_TOKENS]: jsonColorTokensFormat(
          outputSourcePath,
          baseSourcePath,
        ),
      },
    },
    platforms: {
      json: {
        transformGroup: "custom/json",
        files: [{ format: FORMAT_JSON_COLOR_TOKENS }],
      },
    },
    log: cssLogConfig,
  };
}

/**
 * @param sourceFiles Token source files needed to resolve this output.
 * @param outputSourceFile The source file whose tokens should be emitted.
 * @param paletteMode Optional Palette mode to include in exported token names.
 * @returns A Style Dictionary config that emits resolved JavaScript color tokens.
 */
export function getMjsColorTokensConfig(
  sourceFiles: string[],
  outputSourceFile: string,
  paletteMode?: string,
): Config {
  const outputSourcePath = `${TOKENS_DIR_COLOR}/${outputSourceFile}`;

  return {
    source: sourceFiles.map(
      (sourceFile) => `${TOKENS_DIR_COLOR}/${sourceFile}`,
    ),
    hooks: {
      formats: {
        [FORMAT_MJS_COLOR_TOKENS]: mjsColorTokensFormat(
          outputSourcePath,
          paletteMode,
        ),
      },
    },
    platforms: {
      mjs: {
        transformGroup: "custom/mjs",
        files: [{ format: FORMAT_MJS_COLOR_TOKENS }],
      },
    },
    log: cssLogConfig,
  };
}
