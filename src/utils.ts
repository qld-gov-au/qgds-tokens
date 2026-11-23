import path from "path";
import type {
  RGB,
  RGBA,
  VariableAlias,
  VariableComposedColor,
} from "@figma/rest-api-spec";
import { REGEX_TOKEN_REFERENCE_VALUE } from "./constants";
import type { DtcgColorValue, FigmaColorTokenValue } from "./types";

export function getParentFolderFromFilePath(filePath: string): string {
  return path.dirname(filePath).split(path.sep).pop() || "";
}

export function isReference(tokenValue: any): boolean {
  return (
    typeof tokenValue === "string" &&
    REGEX_TOKEN_REFERENCE_VALUE.test(tokenValue)
  );
}

/**
 * Checks whether a value is a non-null, non-array object.
 *
 * @param value - Value to inspect.
 * @returns Whether the value is a record.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Checks whether a value is a Figma variable alias.
 *
 * @param value - Figma variable value to inspect.
 * @returns Whether the value is a variable alias.
 */
export function isVariableAlias(value: unknown): value is VariableAlias {
  return (
    isRecord(value) &&
    value["type"] === "VARIABLE_ALIAS" &&
    typeof value["id"] === "string"
  );
}

/**
 * Checks whether a value is a literal Figma RGB or RGBA color.
 *
 * @param value - Value to inspect.
 * @returns Whether the value contains numeric red, green, and blue channels.
 */
export function isFigmaColor(value: unknown): value is RGB | RGBA {
  return (
    isRecord(value) &&
    typeof value["r"] === "number" &&
    typeof value["g"] === "number" &&
    typeof value["b"] === "number"
  );
}

/**
 * Checks whether a value is a composed Figma color.
 *
 * @param value - Value to inspect.
 * @returns Whether the value contains color and opacity components.
 */
export function isComposedColor(
  value: unknown,
): value is VariableComposedColor {
  return isRecord(value) && "color" in value && "opacity" in value;
}

export function isFigmaColorTokenValue(
  value: unknown,
): value is FigmaColorTokenValue {
  return (
    isRecord(value) &&
    "colorSpace" in value &&
    "components" in value &&
    Array.isArray(value["components"]) &&
    value["components"].length === 3 &&
    "alpha" in value &&
    "hex" in value
  );
}

/**
 * Converts a Figma path into a lowercase, hyphen-separated token name.
 *
 * @param variableName - Slash-separated Figma variable name.
 * @returns The normalized DTCG token name.
 * @throws {Error} If the variable name has an empty or unusable path segment.
 */
export function toTokenName(variableName: string): string {
  const segments = variableName.split("/").map((segment) =>
    segment
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
  );

  if (segments.some((segment) => !segment)) {
    throw new Error(
      `Cannot convert Figma variable name "${variableName}" to a token name.`,
    );
  }

  return segments.join("-");
}

/**
 * Converts a mode name into a lowercase filename segment.
 *
 * @param modeName - Figma mode name.
 * @returns A hyphen-separated filename segment.
 * @throws {Error} If the mode name has no usable characters.
 */
export function toModeSlug(modeName: string): string {
  const slug = modeName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  if (!slug) {
    throw new Error(
      `Cannot convert Figma mode name "${modeName}" to a filename.`,
    );
  }
  return slug;
}

/**
 * Converts a literal Figma RGB/RGBA value into a DTCG sRGB color value.
 *
 * @param color - Literal Figma color.
 * @returns A DTCG color value with a six-digit hex fallback.
 * @throws {Error} If a color component or alpha is outside the valid sRGB range.
 */
export function toDtcgColor(color: RGB | RGBA): DtcgColorValue {
  const components: [number, number, number] = [color.r, color.g, color.b];
  const alpha = "a" in color ? color.a : 1;

  if (
    components.some(
      (component) =>
        !Number.isFinite(component) || component < 0 || component > 1,
    ) ||
    !Number.isFinite(alpha) ||
    alpha < 0 ||
    alpha > 1
  ) {
    throw new Error(
      "Figma color components and opacity must be between 0 and 1.",
    );
  }

  const hex = `#${components
    .map((component) =>
      Math.round(component * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

  return {
    colorSpace: "srgb",
    components,
    alpha,
    hex,
  };
}

/**
 * Resolves a dot-notation path within a nested object
 * @param obj The object to traverse
 * @param path A dot-separated path (e.g., "Size.Positive")
 * @returns The value at the nested path, or undefined if not found
 */
export function getNestedValue(obj: any, path: string): any {
  return path.split(".").reduce((current, key) => current?.[key], obj);
}
