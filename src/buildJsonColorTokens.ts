import StyleDictionary from "style-dictionary";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { DIST_DIR } from "./constants";
import type { ColorTokenFiles } from "./colorTokenFiles";
import { getJsonColorTokensConfig } from "./sd.config";
import { isRecord } from "./utils";

StyleDictionary.registerTransformGroup({
  name: "custom/json",
  transforms: ["name/kebab"],
});

/**
 * Builds one JSON token file for each Theme mode and extension.
 */
export async function buildJsonColorTokens(
  tokenFiles: ColorTokenFiles,
): Promise<void> {
  const totalBuilds =
    tokenFiles.themes.length * (tokenFiles.palettes.length + 1);
  let buildNumber = 0;

  const formatSource = async (
    label: string,
    sourceFiles: string[],
    outputSourceFile: string,
  ): Promise<Record<string, unknown>> => {
    buildNumber += 1;
    console.log(`[${buildNumber}/${totalBuilds}] Building JSON ${label}`);

    // Load dependencies for alias resolution, but let the custom format emit only outputSourceFile.
    const styleDictionary = new StyleDictionary(
      getJsonColorTokensConfig(sourceFiles, outputSourceFile, tokenFiles.base),
      { verbosity: "silent" },
    );
    const formattedFiles = await styleDictionary.formatPlatform("json");
    const output = formattedFiles[0]?.output;

    if (formattedFiles.length !== 1 || typeof output !== "string") {
      throw new Error(`JSON ${label} emitted no tokens.`);
    }

    const tokens: unknown = JSON.parse(output);
    if (!isRecord(tokens) || Object.keys(tokens).length === 0) {
      throw new Error(`JSON ${label} emitted no tokens.`);
    }
    return tokens;
  };

  const jsonOutputDirectory = path.resolve(process.cwd(), DIST_DIR, "json");
  await mkdir(jsonOutputDirectory, { recursive: true });

  for (const theme of tokenFiles.themes) {
    const themeLabel = `${theme.extension ? `${theme.extension} / ` : ""}${theme.mode}`;
    const themeSources = [tokenFiles.base, theme.fileName];
    const output = await formatSource(
      `Theme ${themeLabel}`,
      themeSources,
      theme.fileName,
    );

    // Nest each Palette beside the Theme tokens, under its own Palette mode key.
    for (const palette of tokenFiles.palettes) {
      output[palette.mode] = await formatSource(
        `Palette ${palette.mode} (${themeLabel})`,
        [...themeSources, palette.fileName],
        palette.fileName,
      );
    }

    // Keep Theme modes in separate files; extensions are part of the filename to avoid collisions.
    const outputFileName = `theme.${theme.extension ? `${theme.extension}.` : ""}${theme.mode}.json`;
    await writeFile(
      path.join(jsonOutputDirectory, outputFileName),
      `${JSON.stringify(output, null, 2)}\n`,
    );
  }

  console.log(`Built ${tokenFiles.themes.length} JSON Theme file(s).`);
}
