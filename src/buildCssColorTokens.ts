import StyleDictionary from "style-dictionary";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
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
 * Builds isolated Theme and Palette fragments, then assembles one stylesheet per Theme extension.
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

  const totalBuilds =
    tokenFiles.themes.length + themesByExtension.size * palettes.length;
  const stagingDirectory = await mkdtemp(
    path.join(tmpdir(), "qgds-css-tokens-"),
  );
  // Style Dictionary writes one fragment per isolated source set; the build combines these later.
  const buildPath = `${stagingDirectory}${path.sep}`;
  const fragmentPath = path.join(stagingDirectory, "color-variables.css");
  let buildNumber = 0;

  const buildFragment = async (
    label: string,
    config: Config,
  ): Promise<string> => {
    buildNumber += 1;
    console.log(`[${buildNumber}/${totalBuilds}] Building CSS ${label}`);

    const styleDictionary = new StyleDictionary(config);
    await styleDictionary.buildAllPlatforms();

    const fragment = (await readFile(fragmentPath, "utf8")).trimEnd();

    if (!fragment) {
      throw new Error(`CSS ${label} emitted no variables.`);
    }
    return fragment;
  };

  try {
    const themeVariables = new Map<string, string>();

    for (const theme of tokenFiles.themes) {
      const extension = theme.extension ?? "";
      const label = `${extension || "default"} / ${theme.mode}`;
      const variables = await buildFragment(
        `Theme ${label}`,
        getCssThemeColorsConfig(theme.mode, buildPath, theme.extension),
      );
      themeVariables.set(`${extension}/${theme.mode}`, variables);
    }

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

      const paletteSections: string[] = ["/* Palette variables */"];

      // Root default comes first so a selected non-default palette can override it.
      const orderedPalettes = [
        ...palettes.filter((palette) => palette.mode === "default"),
        ...palettes.filter((palette) => palette.mode !== "default"),
      ];

      for (const palette of orderedPalettes) {
        const label = `${palette.mode} (${extension || "default"})`;
        const variables = await buildFragment(
          `Palette ${label}`,
          getCssPaletteColorsConfig(
            palette.mode,
            defaultTheme.mode,
            buildPath,
            extension || undefined,
          ),
        );

        const selector =
          palette.mode === "default"
            ? ":root,\n.qgds-palette-default"
            : `.qgds-palette-${palette.mode}`;

        paletteSections.push(cssRule(selector, variables));
      }

      const outputPath = path.resolve(
        process.cwd(),
        DIST_DIR,
        "css",
        extension ? `theme.${extension}.css` : "theme.css",
      );

      await mkdir(path.dirname(outputPath), { recursive: true });

      await writeFile(
        outputPath,
        `${[...themeSections, ...paletteSections].join("\n\n")}\n`,
      );
    }
  } finally {
    // Fragments are intermediate only; final consumer stylesheets live under dist/css.
    await rm(stagingDirectory, { recursive: true, force: true });
  }

  console.log(
    `Built ${themesByExtension.size} CSS theme file${themesByExtension.size === 1 ? "" : "s"}.`,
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
