import StyleDictionary from "style-dictionary";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { DIST_DIR } from "./constants";
import type { ColorTokenFiles } from "./colorTokenFiles";
import { getMjsColorTokensConfig } from "./sd.config";
import { isRecord } from "./utils";

StyleDictionary.registerTransformGroup({
  name: "custom/mjs",
  transforms: ["name/camel", "color/hex"],
});

/**
 * Builds an ESM color module for each Theme mode and extension.
 */
export async function buildJsColorTokens(
  tokenFiles: ColorTokenFiles,
): Promise<void> {
  const totalBuilds =
    tokenFiles.themes.length * (tokenFiles.palettes.length + 1);
  let buildNumber = 0;

  const formatSource = async (
    label: string,
    sourceFiles: string[],
    outputSourceFile: string,
    paletteMode?: string,
  ): Promise<Record<string, string>> => {
    buildNumber += 1;
    console.log(`[${buildNumber}/${totalBuilds}] Building MJS ${label}`);

    const styleDictionary = new StyleDictionary(
      getMjsColorTokensConfig(sourceFiles, outputSourceFile, paletteMode),
      { verbosity: "silent" },
    );
    const formattedFiles = await styleDictionary.formatPlatform("mjs");
    const output = formattedFiles[0]?.output;

    if (formattedFiles.length !== 1 || typeof output !== "string") {
      throw new Error(`MJS ${label} emitted no tokens.`);
    }

    const tokens: unknown = JSON.parse(output);
    if (!isRecord(tokens) || Object.keys(tokens).length === 0) {
      throw new Error(`MJS ${label} emitted no tokens.`);
    }

    const colorTokens: Record<string, string> = {};
    for (const [name, value] of Object.entries(tokens)) {
      if (typeof value !== "string") {
        throw new Error(`MJS ${label} emitted an invalid color for "${name}".`);
      }
      colorTokens[name] = value;
    }
    return colorTokens;
  };

  const jsOutputDirectory = path.resolve(process.cwd(), DIST_DIR, "js");
  await mkdir(jsOutputDirectory, { recursive: true });

  for (const theme of tokenFiles.themes) {
    const themeLabel = `${theme.extension ? `${theme.extension} / ` : ""}${theme.mode}`;
    const themeSources = [tokenFiles.base, theme.fileName];
    const tokens = await formatSource(
      `Theme ${themeLabel}`,
      themeSources,
      theme.fileName,
    );

    for (const palette of tokenFiles.palettes) {
      const paletteTokens = await formatSource(
        `Palette ${palette.mode} (${themeLabel})`,
        [...themeSources, palette.fileName],
        palette.fileName,
        palette.mode,
      );
      addTokens(tokens, paletteTokens, themeLabel);
    }

    const source = Object.entries(tokens)
      .map(
        ([name, value]) => `export const ${name} = ${JSON.stringify(value)};`,
      )
      .join("\n");
    const outputFileName = `color-theme.${theme.extension ? `${theme.extension}.` : ""}${theme.mode}.mjs`;
    await writeFile(
      path.join(jsOutputDirectory, outputFileName),
      `${source}\n`,
    );
  }

  console.log(`Built ${tokenFiles.themes.length} MJS Theme file(s).`);
}

function addTokens(
  destination: Record<string, string>,
  source: Record<string, string>,
  themeLabel: string,
): void {
  for (const [name, value] of Object.entries(source)) {
    if (Object.hasOwn(destination, name)) {
      throw new Error(
        `MJS ${themeLabel} has a token name collision for "${name}".`,
      );
    }
    destination[name] = value;
  }
}
