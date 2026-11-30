export type ThemeColorTokenFile = {
  fileName: string;
  mode: string;
  extension?: string;
};

export type PaletteColorTokenFile = {
  fileName: string;
  mode: string;
};

export type ColorTokenFiles = {
  base: string;
  themes: ThemeColorTokenFile[];
  palettes: PaletteColorTokenFile[];
};

const SLUG = "[a-z0-9]+(?:-[a-z0-9]+)*";
const THEME_FILE = new RegExp(
  `^theme\\.(${SLUG})(?:\\.(${SLUG}))?\\.tokens\\.json$`,
);
const PALETTE_FILE = new RegExp(`^palette\\.(${SLUG})\\.tokens\\.json$`);

/**
 * Categorizes supported normalized color-token filenames.
 *
 * @param fileNames - Filenames found in the normalized color-token directory.
 * @returns The Base file and sorted Theme and Palette mode files.
 * @throws {Error} If a supported filename is malformed, duplicated, or missing.
 */
export function categorizeColorTokenFiles(
  fileNames: string[],
): ColorTokenFiles {
  let base: string | undefined;
  const themes: ThemeColorTokenFile[] = [];
  const palettes: PaletteColorTokenFile[] = [];

  for (const fileName of fileNames) {
    if (fileName === "base.tokens.json") {
      if (base) {
        throw new Error("Found more than one Base color token file.");
      }
      base = fileName;
      continue;
    }

    if (fileName.startsWith("base.")) {
      throw new Error(`Unsupported Base color token filename "${fileName}".`);
    }

    if (fileName.startsWith("theme.")) {
      const match = THEME_FILE.exec(fileName);
      if (!match) {
        throw new Error(
          `Unsupported Theme color token filename "${fileName}".`,
        );
      }
      const [, firstSegment, secondSegment] = match;
      if (!firstSegment) {
        throw new Error(`Could not read Theme mode from "${fileName}".`);
      }
      if (secondSegment && firstSegment === "default") {
        throw new Error(
          `Theme extension "default" is reserved for the root Theme output directory.`,
        );
      }
      themes.push(
        secondSegment
          ? {
              fileName,
              extension: firstSegment,
              mode: secondSegment,
            }
          : { fileName, mode: firstSegment },
      );
      continue;
    }

    if (fileName.startsWith("palette.")) {
      const match = PALETTE_FILE.exec(fileName);
      if (!match?.[1]) {
        throw new Error(
          `Unsupported Palette color token filename "${fileName}".`,
        );
      }
      palettes.push({ fileName, mode: match[1] });
    }
  }

  if (!base) {
    throw new Error(
      'Missing required Base color token file "base.tokens.json".',
    );
  }
  if (themes.length === 0) {
    throw new Error("No supported Theme color token files were found.");
  }
  if (palettes.length === 0) {
    throw new Error("No supported Palette color token files were found.");
  }

  const themeModes = new Set<string>();
  for (const theme of themes) {
    const key = `${theme.extension ?? ""}/${theme.mode}`;
    if (themeModes.has(key)) {
      throw new Error(
        `Duplicate Theme color token file for "${theme.extension ?? "default"}" mode "${theme.mode}".`,
      );
    }
    themeModes.add(key);
  }

  const paletteModes = new Set<string>();

  for (const palette of palettes) {
    if (paletteModes.has(palette.mode)) {
      throw new Error(
        `Duplicate Palette color token file for mode "${palette.mode}".`,
      );
    }
    paletteModes.add(palette.mode);
  }

  themes.sort(
    (left, right) =>
      (left.extension ?? "").localeCompare(right.extension ?? "") ||
      left.mode.localeCompare(right.mode),
  );

  palettes.sort((left, right) => left.mode.localeCompare(right.mode));

  return { base, themes, palettes };
}
