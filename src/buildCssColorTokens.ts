import StyleDictionary from "style-dictionary";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { DIST_DIR } from "./constants";
import type { ColorTokenFiles } from "./colorTokenFiles";
import {
  getCssPaletteColorsConfig,
  getCssThemeColorsConfig,
} from "./sd.config";
import type { Config } from "style-dictionary";

StyleDictionary.registerTransformGroup({
  name: "custom/css",
  transforms: ["name/kebab", "color/css"],
});

/**
 * Builds reusable Theme and Palette partials, then assembles one stylesheet per Theme extension.
 */
export async function buildCssColorTokens(
  tokenFiles: ColorTokenFiles,
): Promise<void> {
  const palettes = tokenFiles.palettes;

  // The stylesheet needs a default palette for the root scope.
  if (!palettes.some((palette) => palette.mode === "default")) {
    throw new Error("Missing required default Palette mode for CSS output.");
  }

  // Keep same-named Theme tokens from different extensions in separate output stylesheets.
  const themesByExtension = new Map<
    string,
    (typeof tokenFiles.themes)[number][]
  >();

  for (const theme of tokenFiles.themes) {
    const extension = theme.extension ?? "";
    const variants = themesByExtension.get(extension) ?? [];
    variants.push(theme);
    themesByExtension.set(extension, variants);
  }

  for (const [extension, themes] of themesByExtension) {
    if (!themes.some((theme) => theme.mode === "light")) {
      throw new Error(
        `Missing required light Theme mode for "${extension || "default"}" CSS output.`,
      );
    }
  }

  const totalBuilds = tokenFiles.themes.length + palettes.length;
  let buildNumber = 0;

  const formatFragment = async (
    label: string,
    config: Config,
  ): Promise<string> => {
    buildNumber += 1;
    console.log(`[${buildNumber}/${totalBuilds}] Building CSS ${label}`);

    // formatPlatform returns CSS in memory instead of writing an intermediate file.
    const styleDictionary = new StyleDictionary(config, {
      verbosity: "silent",
    });
    const formattedFiles = await styleDictionary.formatPlatform("css");
    const output = formattedFiles[0]?.output;

    if (formattedFiles.length !== 1 || typeof output !== "string") {
      throw new Error(`CSS ${label} emitted no variables.`);
    }
    const fragment = output.trimEnd();
    if (!fragment) {
      throw new Error(`CSS ${label} emitted no variables.`);
    }
    return fragment;
  };

  const themeVariables = new Map<string, string>();

  for (const theme of tokenFiles.themes) {
    const extension = theme.extension ?? "";
    const label = `${extension || "default"} / ${theme.mode}`;
    const variables = await formatFragment(
      `Theme ${label}`,
      getCssThemeColorsConfig(theme.mode, theme.extension),
    );
    themeVariables.set(`${extension}/${theme.mode}`, variables);
  }

  const cssOutputDirectory = path.resolve(process.cwd(), DIST_DIR, "css");
  await mkdir(cssOutputDirectory, { recursive: true });

  for (const [extension, themes] of themesByExtension) {
    const defaultTheme = themes.find((theme) => theme.mode === "light");
    if (!defaultTheme) {
      throw new Error(
        `Could not find the light Theme mode for "${extension || "default"}".`,
      );
    }

    const themeSections: string[] = [
      "/* Theme variables */",
      cssRule(
        ":root",
        getThemeVariables(themeVariables, extension, defaultTheme.mode),
      ),
    ];

    const darkTheme = themes.find((theme) => theme.mode === "dark");

    // Emit the system preference before explicit selectors so an explicit theme takes precedence.
    if (darkTheme) {
      const darkVariables = getThemeVariables(
        themeVariables,
        extension,
        darkTheme.mode,
      );
      themeSections.push(
        `@media (prefers-color-scheme: dark) {\n  :root {\n${indentCss(darkVariables, 2)}\n  }\n}`,
      );
    }

    const explicitThemes = [
      ...themes.filter((theme) => theme.mode === "light"),
      ...themes.filter((theme) => theme.mode === "dark"),
      ...themes.filter(
        (theme) => theme.mode !== "light" && theme.mode !== "dark",
      ),
    ];

    // Place explicit light/dark choices after the media query; keep other available modes too.
    for (const theme of explicitThemes) {
      const variables = getThemeVariables(
        themeVariables,
        extension,
        theme.mode,
      );

      themeSections.push(
        cssRule(
          `[data-qgds-theme="${theme.mode}"],\n.qgds-theme-${theme.mode}`,
          variables,
        ),
      );
    }

    const themeStylesheet = `${themeSections.join("\n\n")}\n`;
    const themePartialPath = path.join(
      cssOutputDirectory,
      `_color-theme.${extension || "default"}.css`,
    );
    await writeFile(themePartialPath, themeStylesheet);
  }

  // Palette references to Theme tokens remain CSS variables, so one light Theme
  // provides the reference dictionary for reusable Palette partials.
  const paletteReferenceTheme =
    tokenFiles.themes.find(
      (theme) => !theme.extension && theme.mode === "light",
    ) ?? tokenFiles.themes.find((theme) => theme.mode === "light");

  if (!paletteReferenceTheme) {
    throw new Error("Missing required light Theme mode for CSS Palettes.");
  }

  // Root default comes first so a selected non-default palette can override it.
  const orderedPalettes = [
    ...palettes.filter((palette) => palette.mode === "default"),
    ...palettes.filter((palette) => palette.mode !== "default"),
  ];

  for (const palette of orderedPalettes) {
    const variables = await formatFragment(
      `Palette ${palette.mode}`,
      getCssPaletteColorsConfig(
        palette.mode,
        paletteReferenceTheme.mode,
        paletteReferenceTheme.extension,
      ),
    );

    const selector =
      palette.mode === "default"
        ? ":root,\n.qgds-palette-default"
        : `.qgds-palette-${palette.mode}`;
    const paletteStylesheet = `${cssRule(selector, variables)}\n`;

    await writeFile(
      path.join(cssOutputDirectory, `_color-palette-${palette.mode}.css`),
      paletteStylesheet,
    );
  }

  // Assemble consumer bundles from the retained, selector-scoped partials.
  for (const extension of themesByExtension.keys()) {
    const themePartialPath = path.join(
      cssOutputDirectory,
      `_color-theme.${extension || "default"}.css`,
    );
    const themeStylesheet = await readFile(themePartialPath, "utf8");
    const outputPath = path.join(
      cssOutputDirectory,
      extension ? `qgds-color.${extension}.css` : "qgds-color.css",
    );
    const palettePartials = await Promise.all(
      orderedPalettes.map((palette) =>
        readFile(
          path.join(cssOutputDirectory, `_color-palette-${palette.mode}.css`),
          "utf8",
        ),
      ),
    );

    await writeFile(
      outputPath,
      `${[themeStylesheet.trimEnd(), ...palettePartials]
        .join("\n\n")
        .trimEnd()}\n`,
    );
  }

  console.log(
    `Built ${themesByExtension.size} CSS bundle${themesByExtension.size === 1 ? "" : "s"} and ${themesByExtension.size} Theme / ${palettes.length} Palette partials.`,
  );
}

function getThemeVariables(
  themeVariables: Map<string, string>,
  extension: string,
  mode: string,
): string {
  const variables = themeVariables.get(`${extension}/${mode}`);

  if (!variables) {
    throw new Error(
      `Missing built CSS variables for Theme "${extension || "default"}" mode "${mode}".`,
    );
  }
  return variables;
}

function cssRule(selector: string, declarations: string): string {
  return `${selector} {\n${declarations}\n}`;
}

function indentCss(css: string, indentation: number): string {
  const prefix = " ".repeat(indentation);
  return css
    .split("\n")
    .map((line) => `${prefix}${line}`)
    .join("\n");
}
