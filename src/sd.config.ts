import type { Config } from "style-dictionary";
import { formats } from "style-dictionary/enums";
import { DIST_BUILD_DIR } from "./constants";

// getConfig to enable custom brand folder paths
export function getStyleDictionaryColorsConfig(brand: string): Config {
  return {
    source: [`tokens/${brand}/**/*.tokens.json`],
    log: {
      warnings: "warn", // 'warn' | 'error' | 'disabled'
      verbosity: "verbose", // 'default' | 'silent' | 'verbose'
      errors: {
        brokenReferences: "throw", // 'throw' | 'console'
      },
    },
    platforms: {
      scss: {
        transformGroup: "custom/scss",
        buildPath: `${DIST_BUILD_DIR}/scss/${brand}/`,
        files: [
          {
            destination: `color.scss`,
            format: formats.scssVariables,
          },
        ],
      },
      css: {
        transformGroup: "custom/scss",
        buildPath: `${DIST_BUILD_DIR}/css/${brand}/`,
        files: [
          {
            destination: `color.css`,
            format: formats.cssVariables,
          },
        ],
      },
    },
  };
}
