import StyleDictionary from "style-dictionary";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { compile } from "sass";
import { DIST_DIR, TOKENS_DIR } from "../src/constants";
import { categorizeColorTokenFiles } from "../src/colorTokenFiles";
import {
  baseColorConfig,
  getPaletteColorsConfig,
  getThemeColorsConfig,
} from "../src/sd.config";
import { ScssColorReference } from "../src/sd.transforms";

StyleDictionary.registerTransform(ScssColorReference);
StyleDictionary.registerTransformGroup({
  name: "custom/scss",
  transforms: ["name/kebab", "color/css", ScssColorReference.name],
});

async function buildColorTokens(): Promise<void> {
  const tokenDirectory = path.resolve(process.cwd(), TOKENS_DIR, "color");
  const entries = await readdir(tokenDirectory, { withFileTypes: true });
  const tokenFiles = categorizeColorTokenFiles(
    entries.filter((entry) => entry.isFile()).map((entry) => entry.name),
  );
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

  for (const scssFile of generatedScssFiles) {
    compile(scssFile);
  }

  console.log(`Built ${totalBuilds} SCSS color outputs.`);
  console.log(`Validated ${generatedScssFiles.length} modules with Dart Sass.`);
}

buildColorTokens().catch((error: unknown) => {
  console.error("SCSS color token build failed:", error);
  process.exitCode = 1;
});
