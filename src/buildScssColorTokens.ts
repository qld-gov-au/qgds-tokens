import StyleDictionary from "style-dictionary";
import path from "node:path";
import { compile } from "sass";
import { DIST_DIR } from "./constants";
import type { ColorTokenFiles } from "./colorTokenFiles";
import {
  baseColorConfig,
  getPaletteColorsConfig,
  getThemeColorsConfig,
} from "./sd.config";
import { ScssColorReferenceTransform } from "./sd.transforms";

StyleDictionary.registerTransform(ScssColorReferenceTransform);
StyleDictionary.registerTransformGroup({
  name: "custom/scss",
  transforms: ["name/kebab", "color/css", ScssColorReferenceTransform.name],
});

/**
 * Builds the Sass dependency layers, then compiles each generated module to validate its imports.
 */
export async function buildScssColorTokens(
  tokenFiles: ColorTokenFiles,
): Promise<void> {
  const totalBuilds =
    1 +
    tokenFiles.themes.length +
    tokenFiles.themes.length * tokenFiles.palettes.length;
  const generatedScssFiles = [
    path.resolve(process.cwd(), DIST_DIR, "scss", "color", "base.scss"),
  ];
  let buildNumber = 0;

  const build = async (
    label: string,
    config: ConstructorParameters<typeof StyleDictionary>[0],
  ): Promise<void> => {
    buildNumber += 1;
    console.log(`[${buildNumber}/${totalBuilds}] Building ${label}`);
    const styleDictionary = new StyleDictionary(config);
    await styleDictionary.buildAllPlatforms();
  };

  console.log("Building SCSS color tokens...");

  // Base is shared by every Theme and Palette, so emit it only once.
  await build("Base", baseColorConfig);

  for (const theme of tokenFiles.themes) {
    const themeLabel = `${theme.extension ?? "default"} / ${theme.mode}`;
    const themeOutputDirectory = path.resolve(
      process.cwd(),
      DIST_DIR,
      "scss",
      "color",
      theme.extension ?? "default",
      theme.mode,
    );
    await build(
      `Theme ${themeLabel}`,
      getThemeColorsConfig(theme.mode, theme.extension),
    );
    generatedScssFiles.push(path.join(themeOutputDirectory, "theme.scss"));

    // Each Palette needs the matching Theme module available to Sass references.
    for (const palette of tokenFiles.palettes) {
      await build(
        `Palette ${palette.mode} (${themeLabel})`,
        getPaletteColorsConfig(palette.mode, theme.mode, theme.extension),
      );
      generatedScssFiles.push(
        path.join(themeOutputDirectory, `palette-${palette.mode}.scss`),
      );
    }
  }

  // Compile the actual modules so missing @use dependencies and Sass errors fail the build.
  for (const scssFile of generatedScssFiles) {
    compile(scssFile);
  }

  console.log(`Built ${totalBuilds} SCSS color outputs.`);
  console.log(`Validated ${generatedScssFiles.length} modules with Dart Sass.`);
}
