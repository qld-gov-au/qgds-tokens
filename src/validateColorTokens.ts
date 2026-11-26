import { QGDS_FIGMA_COMPOSED_COLOR_EXTENSION } from "./constants";
import { isRecord } from "./utils";

type ColorCollection = "base" | "theme" | "palette";

type DtcgColorFile = {
  fileName: string;
  document: unknown;
};

type ParsedColorFile = DtcgColorFile & {
  collection: ColorCollection;
  mode?: string;
  extension?: string;
  tokens: Record<string, unknown>;
};

export type ColorTokenValidationResult = {
  fileCount: number;
  tokenCount: number;
  modeCombinationCount: number;
};

const COLOR_FILE_NAME =
  /^(base|theme|palette)(?:\.([a-z0-9]+(?:-[a-z0-9]+)*))?(?:\.([a-z0-9]+(?:-[a-z0-9]+)*))?\.tokens\.json$/;
const TOKEN_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COLOR_REFERENCE = /^\{([^{}]+)\}$/;

/**
 * Validates a DTCG color value or a reference to another token.
 *
 * @param value - Token value to validate.
 * @param label - File and token name for diagnostic messages.
 * @param errors - Collected validation errors.
 * @returns The referenced token name, if the value is an alias.
 */
function validateColorValue(
  value: unknown,
  label: string,
  errors: string[],
): string | undefined {
  if (typeof value === "string") {
    const reference = COLOR_REFERENCE.exec(value);
    if (!reference?.[1]) {
      errors.push(
        `${label}: $value must be a color object or token reference.`,
      );
      return undefined;
    }
    return reference[1];
  }

  if (!isRecord(value)) {
    errors.push(`${label}: $value must be a color object or token reference.`);
    return undefined;
  }

  if (value["colorSpace"] !== "srgb") {
    errors.push(`${label}: colorSpace must be "srgb".`);
  }
  const components = value["components"];
  if (
    !Array.isArray(components) ||
    components.length !== 3 ||
    components.some(
      (component) =>
        typeof component !== "number" ||
        !Number.isFinite(component) ||
        component < 0 ||
        component > 1,
    )
  ) {
    errors.push(
      `${label}: sRGB components must be three finite numbers between 0 and 1.`,
    );
  }

  const alpha = value["alpha"];
  if (
    alpha !== undefined &&
    (typeof alpha !== "number" ||
      !Number.isFinite(alpha) ||
      alpha < 0 ||
      alpha > 1)
  ) {
    errors.push(`${label}: alpha must be a finite number between 0 and 1.`);
  }

  const hex = value["hex"];
  if (
    hex !== undefined &&
    (typeof hex !== "string" || !/^#[0-9a-fA-F]{6}$/.test(hex))
  ) {
    errors.push(`${label}: hex must be a six-digit CSS color.`);
  }

  return undefined;
}

/**
 * Checks the QGDS extension used to retain Figma composed-color opacity.
 *
 * @param token - Token object to validate.
 * @param label - File and token name for diagnostic messages.
 * @param errors - Collected validation errors.
 */
function validateExtensions(
  token: Record<string, unknown>,
  label: string,
  errors: string[],
): void {
  const extensions = token["$extensions"];
  if (extensions === undefined) {
    return;
  }
  if (!isRecord(extensions)) {
    errors.push(`${label}: $extensions must be an object.`);
    return;
  }

  const qgdsExtension = extensions[QGDS_FIGMA_COMPOSED_COLOR_EXTENSION];
  if (qgdsExtension === undefined) {
    return;
  }
  if (!isRecord(qgdsExtension)) {
    errors.push(`${label}: QGDS extension must be an object.`);
    return;
  }
  const composedColor = qgdsExtension["figmaComposedColor"];
  if (!isRecord(composedColor)) {
    errors.push(`${label}: figmaComposedColor extension must be an object.`);
    return;
  }
  const opacityPercent = composedColor["opacityPercent"];
  if (
    typeof opacityPercent !== "number" ||
    !Number.isFinite(opacityPercent) ||
    opacityPercent < 0 ||
    opacityPercent > 100
  ) {
    errors.push(
      `${label}: figmaComposedColor.opacityPercent must be between 0 and 100.`,
    );
  }
}

/**
 * Parses supported filenames and validates every token in a document.
 *
 * @param file - File name and parsed JSON document.
 * @param errors - Collected validation errors.
 * @returns The parsed file metadata, when its root is valid.
 */
function parseColorFile(
  file: DtcgColorFile,
  errors: string[],
): ParsedColorFile | undefined {
  const match = COLOR_FILE_NAME.exec(file.fileName);
  if (!match) {
    errors.push(`${file.fileName}: unsupported color document filename.`);
    return undefined;
  }

  const collection = match[1] as ColorCollection;
  const secondSegment = match[2];
  const thirdSegment = match[3];
  const mode =
    collection === "theme" && thirdSegment ? thirdSegment : secondSegment;
  const extension =
    collection === "theme" && thirdSegment ? secondSegment : undefined;
  if (
    (collection === "base" && (secondSegment || thirdSegment)) ||
    (collection !== "base" && !mode) ||
    (collection === "theme" && thirdSegment && !secondSegment) ||
    (collection === "palette" && thirdSegment)
  ) {
    errors.push(`${file.fileName}: collection filename has an invalid mode.`);
  }
  if (!isRecord(file.document)) {
    errors.push(`${file.fileName}: document must be a JSON object.`);
    return undefined;
  }

  const tokens: Record<string, unknown> = {};
  for (const [name, candidate] of Object.entries(file.document)) {
    const label = `${file.fileName} / ${name}`;
    if (
      !TOKEN_NAME.test(name) ||
      name.startsWith("$") ||
      name.startsWith("qgds-") ||
      name.includes("{") ||
      name.includes("}") ||
      name.includes(".")
    ) {
      errors.push(`${label}: token name is not a normalized DTCG name.`);
    }
    if (!isRecord(candidate)) {
      errors.push(`${label}: token must be an object.`);
      continue;
    }
    tokens[name] = candidate;
    if (candidate["$type"] !== "color") {
      errors.push(`${label}: $type must be "color".`);
    }
    if (!Object.hasOwn(candidate, "$value")) {
      errors.push(`${label}: token is missing $value.`);
    } else {
      validateColorValue(candidate["$value"], label, errors);
    }
    const description = candidate["$description"];
    if (description !== undefined && typeof description !== "string") {
      errors.push(`${label}: $description must be a string.`);
    }
    validateExtensions(candidate, label, errors);
  }

  if (Object.keys(tokens).length === 0) {
    errors.push(
      `${file.fileName}: color document must contain at least one token.`,
    );
  }
  return { ...file, collection, mode, extension, tokens };
}

/**
 * Validates aliases and cycles for one active set of collection modes.
 *
 * @param files - The Base, Theme, and Palette documents for this combination.
 * @param errors - Collected validation errors.
 */
function validateModeCombination(
  files: ParsedColorFile[],
  errors: string[],
): void {
  const tokenFiles = new Map<string, string>();
  const tokens = new Map<string, Record<string, unknown>>();

  for (const file of files) {
    for (const [name, candidate] of Object.entries(file.tokens)) {
      const previousFile = tokenFiles.get(name);
      if (previousFile) {
        errors.push(
          `${file.fileName} / ${name}: token name collides with ${previousFile}.`,
        );
        continue;
      }
      if (!isRecord(candidate)) {
        continue;
      }
      tokenFiles.set(name, file.fileName);
      tokens.set(name, candidate);
    }
  }

  const references = new Map<string, string>();
  for (const [name, token] of tokens) {
    const value = token["$value"];
    if (typeof value !== "string") {
      continue;
    }
    const reference = COLOR_REFERENCE.exec(value)?.[1];
    if (!reference) {
      continue;
    }
    if (!tokens.has(reference)) {
      errors.push(
        `${tokenFiles.get(name)} / ${name}: reference "${reference}" does not resolve in this mode combination.`,
      );
      continue;
    }
    references.set(name, reference);
  }

  const visits = new Map<string, "visiting" | "visited">();
  const stack: string[] = [];
  const reportedCycles = new Set<string>();
  const visit = (name: string): void => {
    if (visits.get(name) === "visited") {
      return;
    }
    if (visits.get(name) === "visiting") {
      const cycleStart = stack.indexOf(name);
      const cycle = [...stack.slice(cycleStart), name];
      const canonicalCycle = [...new Set(cycle.slice(0, -1))].sort().join("|");
      if (!reportedCycles.has(canonicalCycle)) {
        errors.push(`Alias cycle detected: ${cycle.join(" -> ")}.`);
        reportedCycles.add(canonicalCycle);
      }
      return;
    }

    visits.set(name, "visiting");
    stack.push(name);
    const target = references.get(name);
    if (target) {
      visit(target);
    }
    stack.pop();
    visits.set(name, "visited");
  };

  for (const name of references.keys()) {
    visit(name);
  }
}

/**
 * Validates normalized token documents and every collection-mode combination.
 *
 * @param files - Parsed JSON documents and their filenames.
 * @returns Counts for the validated files, tokens, and mode combinations.
 * @throws {Error} If any document, token, mode, reference, or name is invalid.
 */
export function validateColorTokens(
  files: DtcgColorFile[],
): ColorTokenValidationResult {
  const errors: string[] = [];
  const parsedFiles = files
    .map((file) => parseColorFile(file, errors))
    .filter((file): file is ParsedColorFile => file !== undefined);
  const baseFiles = parsedFiles.filter((file) => file.collection === "base");
  const themeFiles = parsedFiles.filter((file) => file.collection === "theme");
  const rootThemeFiles = themeFiles.filter((file) => !file.extension);
  const extensionGroups = new Map<string, ParsedColorFile[]>();
  for (const file of themeFiles) {
    if (file.extension) {
      const group = extensionGroups.get(file.extension) ?? [];
      group.push(file);
      extensionGroups.set(file.extension, group);
    }
  }
  const paletteFiles = parsedFiles.filter(
    (file) => file.collection === "palette",
  );

  if (baseFiles.length !== 1) {
    errors.push(
      `Expected exactly one Base document, found ${baseFiles.length}.`,
    );
  }
  if (rootThemeFiles.length === 0) {
    errors.push("Expected at least one Theme mode document.");
  }
  if (paletteFiles.length === 0) {
    errors.push("Expected at least one Palette mode document.");
  }

  const validateModeFiles = (
    group: ParsedColorFile[],
    groupName: string,
  ): void => {
    const modes = new Set<string>();
    for (const file of group) {
      if (file.mode && modes.has(file.mode)) {
        errors.push(
          `${file.fileName}: duplicate ${groupName} mode "${file.mode}".`,
        );
      }
      if (file.mode) {
        modes.add(file.mode);
      }
    }
    const expectedNames = group[0] ? Object.keys(group[0].tokens).sort() : [];
    for (const file of group.slice(1)) {
      const names = Object.keys(file.tokens).sort();
      if (JSON.stringify(names) !== JSON.stringify(expectedNames)) {
        errors.push(
          `${file.fileName}: ${groupName} token names differ from the other modes.`,
        );
      }
    }
  };
  validateModeFiles(rootThemeFiles, "Theme");
  validateModeFiles(paletteFiles, "Palette");
  for (const [extension, filesForExtension] of extensionGroups) {
    validateModeFiles(filesForExtension, `Theme extension "${extension}"`);
  }

  const base = baseFiles[0];
  if (base && themeFiles.length && paletteFiles.length) {
    for (const theme of themeFiles) {
      for (const palette of paletteFiles) {
        validateModeCombination([base, theme, palette], errors);
      }
    }
  }

  if (errors.length > 0) {
    throw new Error(`Token validation failed:\n- ${errors.join("\n- ")}`);
  }

  return {
    fileCount: parsedFiles.length,
    tokenCount: parsedFiles.reduce(
      (total, file) => total + Object.keys(file.tokens).length,
      0,
    ),
    modeCombinationCount: themeFiles.length * paletteFiles.length,
  };
}
