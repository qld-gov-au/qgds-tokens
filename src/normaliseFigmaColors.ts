import type {
  GetLocalVariablesResponse,
  LocalVariable,
  LocalVariableCollection,
} from "@figma/rest-api-spec";
import { COLOR_COLLECTIONS } from "./constants";
import { filterFigmaColorVariables } from "./filterFigmaColors";
import {
  isComposedColor,
  isFigmaColor,
  isVariableAlias,
  toDtcgColor,
  toModeSlug,
  toTokenName,
} from "./utils";
import type { DtcgColorValue } from "./types";
export type { DtcgColorValue } from "./types";

export type DtcgColorToken = {
  $type: "color";
  $value: DtcgColorValue | `{${string}}`;
  $description?: string;
  $extensions?: {
    "com.qld.gov.au.qgds-tokens": {
      figmaComposedColor: { opacityPercent: number };
    };
  };
};

export type DtcgColorDocument = Record<string, DtcgColorToken>;

export type NormalizedColorFile = {
  fileName: string;
  collection: string;
  mode: string;
  tokens: DtcgColorDocument;
};

export const QGDS_FIGMA_COMPOSED_COLOR_EXTENSION = "com.qld.gov.au.qgds-tokens";

type ResolvedValue =
  | { type: "COLOR"; value: DtcgColorValue }
  | { type: "FLOAT"; value: number };

type ColorCollectionName = (typeof COLOR_COLLECTIONS)[number];
type CollectionEntry = {
  id: string;
  name: string;
  collection: LocalVariableCollection;
};
type VariableResolver = (variableId: string) => ResolvedValue;

/**
 * Creates a value resolver for one active Base, Theme, and Palette mode combination.
 *
 * @param variablesById - All variables in the original Figma response.
 * @param collectionsById - Selected collection names keyed by ID.
 * @param activeModes - Active mode IDs keyed by collection ID.
 * @param selectedCollectionIds - IDs of selected local collections.
 * @param modeNames - Active mode names keyed by collection ID.
 * @param valueOverrides - Active extended-collection values keyed by variable ID.
 * @returns A resolver that follows aliases and detects cycles.
 */
function createVariableResolver(
  variablesById: ReadonlyMap<string, LocalVariable>,
  collectionsById: ReadonlyMap<string, string>,
  activeModes: ReadonlyMap<string, string>,
  selectedCollectionIds: ReadonlySet<string>,
  modeNames: ReadonlyMap<string, string>,
  valueOverrides: ReadonlyMap<string, unknown> = new Map(),
): VariableResolver {
  const resolvedCache = new Map<string, ResolvedValue>();
  const resolving = new Set<string>();
  const resolvingStack: string[] = [];

  const resolveVariable = (variableId: string): ResolvedValue => {
    const cached = resolvedCache.get(variableId);
    if (cached) {
      return cached;
    }

    const variable = variablesById.get(variableId);
    if (!variable) {
      throw new Error(
        `Alias target "${variableId}" does not exist in the Figma response.`,
      );
    }
    if (resolving.has(variableId)) {
      const cycle = [...resolvingStack, variableId]
        .map((id) => variablesById.get(id)?.name ?? id)
        .join(" -> ");
      throw new Error(`Figma variable alias cycle detected: ${cycle}.`);
    }
    if (
      variable.remote ||
      variable.deletedButReferenced ||
      !selectedCollectionIds.has(variable.variableCollectionId) ||
      variable.name
        .split("/")
        .some((segment) => segment.trimStart().startsWith("_"))
    ) {
      throw new Error(
        `Alias target "${variable.name}" (${variable.id}) is excluded from color output.`,
      );
    }

    const modeId = activeModes.get(variable.variableCollectionId);
    if (!modeId) {
      throw new Error(
        `No active mode is configured for alias target "${variable.name}".`,
      );
    }
    if (!Object.hasOwn(variable.valuesByMode, modeId)) {
      const collectionName = collectionsById.get(variable.variableCollectionId);
      throw new Error(
        `Variable "${variable.name}" in collection "${collectionName ?? variable.variableCollectionId}" has no value for active mode "${modeNames.get(variable.variableCollectionId) ?? modeId}".`,
      );
    }

    resolving.add(variableId);
    resolvingStack.push(variableId);
    try {
      const value = valueOverrides.has(variable.id)
        ? valueOverrides.get(variable.id)
        : variable.valuesByMode[modeId];
      const resolved = resolveVariableValue(variable, value);
      resolvedCache.set(variableId, resolved);
      return resolved;
    } finally {
      resolvingStack.pop();
      resolving.delete(variableId);
    }
  };

  const resolveVariableValue = (
    variable: LocalVariable,
    value: unknown,
  ): ResolvedValue => {
    if (variable.resolvedType === "COLOR") {
      if (isVariableAlias(value)) {
        const target = resolveVariable(value.id);
        if (target.type !== "COLOR") {
          throw new Error(
            `Color variable "${variable.name}" aliases non-color variable "${value.id}".`,
          );
        }
        return target;
      }

      if (isComposedColor(value)) {
        const color = isVariableAlias(value.color)
          ? resolveVariable(value.color.id)
          : isFigmaColor(value.color)
            ? {
                type: "COLOR" as const,
                value: toDtcgColor(value.color),
              }
            : undefined;
        if (!color || color.type !== "COLOR") {
          throw new Error(
            `Composed color "${variable.name}" has an invalid color component.`,
          );
        }

        let opacity: number;
        if (isVariableAlias(value.opacity)) {
          const opacityValue = resolveVariable(value.opacity.id);
          if (opacityValue.type !== "FLOAT") {
            throw new Error(
              `Composed color "${variable.name}" aliases non-number opacity "${value.opacity.id}".`,
            );
          }
          opacity = opacityValue.value;
        } else if (typeof value.opacity === "number") {
          opacity = value.opacity;
        } else {
          throw new Error(
            `Composed color "${variable.name}" has an invalid opacity component.`,
          );
        }

        if (!Number.isFinite(opacity) || opacity < 0 || opacity > 100) {
          throw new Error(
            `Composed color "${variable.name}" has opacity outside the range 0 to 100 percent.`,
          );
        }
        return {
          type: "COLOR",
          value: {
            ...color.value,
            alpha: color.value.alpha * (opacity / 100),
          },
        };
      }

      if (isFigmaColor(value)) {
        return { type: "COLOR", value: toDtcgColor(value) };
      }
      throw new Error(
        `Color variable "${variable.name}" has an unsupported value.`,
      );
    }

    if (variable.resolvedType === "FLOAT") {
      if (isVariableAlias(value)) {
        const target = resolveVariable(value.id);
        if (target.type !== "FLOAT") {
          throw new Error(
            `Number variable "${variable.name}" aliases non-number variable "${value.id}".`,
          );
        }
        return target;
      }
      if (typeof value === "number" && Number.isFinite(value)) {
        return { type: "FLOAT", value };
      }
    }

    throw new Error(
      `Alias target "${variable.name}" has unsupported type "${variable.resolvedType}" or value.`,
    );
  };

  return resolveVariable;
}

/**
 * Validates every selected color variable for one active mode combination.
 *
 * @param variables - Selected color variables.
 * @param activeModes - Active mode IDs keyed by collection ID.
 * @param tokenNameById - Normalized names keyed by variable ID.
 * @param resolveVariable - Resolver for this mode combination.
 * @throws {Error} If a mode value is missing or cannot resolve to a color.
 */
function validateModeCombination(
  variables: LocalVariable[],
  activeModes: ReadonlyMap<string, string>,
  tokenNameById: ReadonlyMap<string, string>,
  resolveVariable: VariableResolver,
): void {
  for (const variable of variables) {
    const modeId = activeModes.get(variable.variableCollectionId);
    if (!modeId || !Object.hasOwn(variable.valuesByMode, modeId)) {
      throw new Error(
        `Color variable "${variable.name}" has no value for its active mode.`,
      );
    }

    const resolved = resolveVariable(variable.id);
    if (resolved.type !== "COLOR") {
      throw new Error(
        `Color variable "${variable.name}" did not resolve to a color.`,
      );
    }
    if (!tokenNameById.has(variable.id)) {
      throw new Error(
        `No normalized token name exists for "${variable.name}".`,
      );
    }
  }
}

/**
 * Builds one DTCG document for a selected collection mode.
 *
 * @param variables - Variables to include in this collection-mode document.
 * @param activeModes - Active mode IDs keyed by collection ID.
 * @param tokenNameById - Normalized names keyed by variable ID.
 * @param resolveVariable - Resolver for the active combination.
 * @param valueOverrides - Values that override the variables' active modes.
 * @returns The DTCG tokens for this mode.
 * @throws {Error} If a value or alias cannot be represented in the output.
 */
function createCollectionModeTokens(
  variables: LocalVariable[],
  activeModes: ReadonlyMap<string, string>,
  tokenNameById: ReadonlyMap<string, string>,
  resolveVariable: VariableResolver,
  valueOverrides: ReadonlyMap<string, unknown> = new Map(),
): DtcgColorDocument {
  const tokens: DtcgColorDocument = {};

  for (const variable of variables) {
    const modeId = activeModes.get(variable.variableCollectionId);
    if (!modeId || !Object.hasOwn(variable.valuesByMode, modeId)) {
      throw new Error(
        `Color variable "${variable.name}" has no value for active mode "${modeId}".`,
      );
    }
    const value = valueOverrides.has(variable.id)
      ? valueOverrides.get(variable.id)
      : variable.valuesByMode[modeId];
    const tokenName = tokenNameById.get(variable.id);
    if (!tokenName) {
      throw new Error(
        `No normalized token name exists for "${variable.name}".`,
      );
    }

    let tokenValue: DtcgColorValue | `{${string}}`;
    let opacityPercent: number | undefined;
    if (isVariableAlias(value)) {
      const targetName = tokenNameById.get(value.id);
      if (!targetName) {
        throw new Error(
          `Alias from "${variable.name}" targets a color that is not included in the output: "${value.id}".`,
        );
      }
      tokenValue = `{${targetName}}`;
    } else if (isComposedColor(value)) {
      if (isVariableAlias(value.color)) {
        const targetName = tokenNameById.get(value.color.id);
        if (!targetName) {
          throw new Error(
            `Composed color "${variable.name}" targets a color that is not included in the output: "${value.color.id}".`,
          );
        }
        tokenValue = `{${targetName}}`;
      } else if (isFigmaColor(value.color)) {
        tokenValue = toDtcgColor(value.color);
      } else {
        throw new Error(
          `Composed color "${variable.name}" has an invalid color component.`,
        );
      }

      if (isVariableAlias(value.opacity)) {
        const resolvedOpacity = resolveVariable(value.opacity.id);
        if (resolvedOpacity.type !== "FLOAT") {
          throw new Error(
            `Composed color "${variable.name}" aliases non-number opacity "${value.opacity.id}".`,
          );
        }
        opacityPercent = resolvedOpacity.value;
      } else if (typeof value.opacity === "number") {
        opacityPercent = value.opacity;
      } else {
        throw new Error(
          `Composed color "${variable.name}" has an invalid opacity component.`,
        );
      }

      if (
        !Number.isFinite(opacityPercent) ||
        opacityPercent < 0 ||
        opacityPercent > 100
      ) {
        throw new Error(
          `Composed color "${variable.name}" has opacity outside the range 0 to 100 percent.`,
        );
      }
    } else if (isFigmaColor(value)) {
      tokenValue = toDtcgColor(value);
    } else {
      throw new Error(
        `Color variable "${variable.name}" has an unsupported value.`,
      );
    }

    const token: DtcgColorToken = {
      $type: "color",
      $value: tokenValue,
    };
    if (variable.description.trim()) {
      token.$description = variable.description;
    }
    if (opacityPercent !== undefined) {
      token.$extensions = {
        [QGDS_FIGMA_COMPOSED_COLOR_EXTENSION]: {
          figmaComposedColor: { opacityPercent },
        },
      };
    }
    tokens[tokenName] = token;
  }

  return tokens;
}

/**
 * Finds a selected collection by its supported name.
 *
 * @param entries - Selected collection entries.
 * @param name - Supported collection name.
 * @returns The matching collection entry.
 * @throws {Error} If the collection is missing.
 */
function getCollectionEntry(
  entries: CollectionEntry[],
  name: ColorCollectionName,
): CollectionEntry {
  const entry = entries.find((candidate) => candidate.name === name);
  if (!entry) {
    throw new Error(`Missing selected Figma collection "${name}".`);
  }
  return entry;
}

/**
 * Creates DTCG color documents for each selected collection mode.
 *
 * @param response - Successful local variables response from Figma.
 * @returns One normalized DTCG document per collection mode.
 * @throws {Error} If names collide, mode values are missing, or aliases cannot be resolved.
 */
export function normaliseFigmaColors(
  response: GetLocalVariablesResponse,
): NormalizedColorFile[] {
  const filteredResponse = filterFigmaColorVariables(response);
  const collections = filteredResponse.meta.variableCollections;
  const collectionEntries = COLOR_COLLECTIONS.map((name) => {
    const entry = Object.entries(collections).find(
      ([, collection]) => collection.name === name,
    );
    if (!entry) {
      throw new Error(`Missing selected Figma collection "${name}".`);
    }
    return { id: entry[0], name, collection: entry[1] };
  });
  const theme = getCollectionEntry(collectionEntries, "Theme");
  const extensionEntries = Object.entries(collections)
    .filter(
      ([, collection]) =>
        collection.isExtension &&
        collection.parentVariableCollectionId === theme.id,
    )
    .map(([id, collection]) => ({
      id,
      name: collection.name,
      collection,
    }));
  const allCollectionEntries = [...collectionEntries, ...extensionEntries];
  const variables = Object.values(filteredResponse.meta.variables).sort(
    (left, right) => left.name.localeCompare(right.name),
  );
  const variablesByTokenName = new Map<string, LocalVariable>();

  for (const variable of variables) {
    const tokenName = toTokenName(variable.name);
    const existing = variablesByTokenName.get(tokenName);
    if (existing) {
      throw new Error(
        `Figma variable names "${existing.name}" and "${variable.name}" both normalize to "${tokenName}".`,
      );
    }
    variablesByTokenName.set(tokenName, variable);
  }

  const tokenNameById = new Map(
    [...variablesByTokenName.entries()].map(([tokenName, variable]) => [
      variable.id,
      tokenName,
    ]),
  );
  const variablesById = new Map(
    Object.values(response.meta.variables).map((variable) => [
      variable.id,
      variable,
    ]),
  );
  const selectedCollectionIds = new Set(
    allCollectionEntries.map(({ id }) => id),
  );
  const collectionsById = new Map(
    allCollectionEntries.map(({ id, name }) => [id, name]),
  );
  const outputFiles = new Map<string, NormalizedColorFile>();
  const base = getCollectionEntry(collectionEntries, "Base");
  const palette = getCollectionEntry(collectionEntries, "Palette");
  const rootCollectionIds = new Set(collectionEntries.map(({ id }) => id));
  const variablesByCollection = new Map<string, LocalVariable[]>();
  for (const variable of variables) {
    const collectionVariables =
      variablesByCollection.get(variable.variableCollectionId) ?? [];
    collectionVariables.push(variable);
    variablesByCollection.set(
      variable.variableCollectionId,
      collectionVariables,
    );
  }
  const getVariablesForCollection = (collectionId: string): LocalVariable[] =>
    variablesByCollection.get(collectionId) ?? [];
  const rootVariables = collectionEntries.flatMap(({ id }) =>
    getVariablesForCollection(id),
  );

  for (const baseMode of base.collection.modes) {
    for (const themeMode of theme.collection.modes) {
      for (const paletteMode of palette.collection.modes) {
        const activeModes = new Map([
          [base.id, baseMode.modeId],
          [theme.id, themeMode.modeId],
          [palette.id, paletteMode.modeId],
        ]);
        const modeNames = new Map([
          [base.id, baseMode.name],
          [theme.id, themeMode.name],
          [palette.id, paletteMode.name],
        ]);
        const resolveVariable = createVariableResolver(
          variablesById,
          collectionsById,
          activeModes,
          selectedCollectionIds,
          modeNames,
        );
        validateModeCombination(
          rootVariables,
          activeModes,
          tokenNameById,
          resolveVariable,
        );

        for (const entry of collectionEntries) {
          const modeId = activeModes.get(entry.id);
          if (!modeId) {
            throw new Error(
              `No active mode is configured for collection "${entry.name}".`,
            );
          }
          const mode = entry.collection.modes.find(
            (candidate) => candidate.modeId === modeId,
          );
          if (!mode) {
            throw new Error(
              `Active mode "${modeId}" does not exist in collection "${entry.name}".`,
            );
          }

          const tokens = createCollectionModeTokens(
            getVariablesForCollection(entry.id),
            activeModes,
            tokenNameById,
            resolveVariable,
          );
          const collectionSlug = toModeSlug(entry.name);
          const modeSuffix =
            entry.name === "Base" && entry.collection.modes.length === 1
              ? ""
              : `.${toModeSlug(mode.name)}`;
          const fileName = `${collectionSlug}${modeSuffix}.tokens.json`;
          const existingFile = outputFiles.get(fileName);
          if (
            existingFile &&
            JSON.stringify(existingFile.tokens) !== JSON.stringify(tokens)
          ) {
            throw new Error(
              `Collection mode "${entry.name} / ${mode.name}" has values that depend on another collection mode.`,
            );
          }
          if (!existingFile) {
            outputFiles.set(fileName, {
              fileName,
              collection: entry.name,
              mode: mode.name,
              tokens,
            });
          }
        }
      }
    }
  }

  for (const entry of extensionEntries) {
    const extensionVariables = getVariablesForCollection(entry.id);
    const extensionSlug = toModeSlug(entry.name);

    for (const extensionMode of entry.collection.modes) {
      const parentMode = theme.collection.modes.find(
        (mode) => mode.modeId === extensionMode.parentModeId,
      );
      if (!parentMode) {
        throw new Error(
          `Theme extension "${entry.name}" mode "${extensionMode.name}" does not map to a Theme mode.`,
        );
      }
      const parentModeId = parentMode.modeId;

      const overrides = new Map<string, unknown>();
      for (const [variableId, valuesByMode] of Object.entries(
        entry.collection.variableOverrides ?? {},
      )) {
        if (Object.hasOwn(valuesByMode, extensionMode.modeId)) {
          overrides.set(variableId, valuesByMode[extensionMode.modeId]);
        }
      }

      for (const baseMode of base.collection.modes) {
        for (const paletteMode of palette.collection.modes) {
          const activeModes = new Map([
            [base.id, baseMode.modeId],
            [theme.id, parentModeId],
            [palette.id, paletteMode.modeId],
            [entry.id, extensionMode.modeId],
          ]);
          const modeNames = new Map([
            [base.id, baseMode.name],
            [theme.id, parentMode.name],
            [palette.id, paletteMode.name],
            [entry.id, extensionMode.name],
          ]);
          const resolveVariable = createVariableResolver(
            variablesById,
            collectionsById,
            activeModes,
            new Set([...rootCollectionIds, entry.id]),
            modeNames,
            overrides,
          );
          const themeVariables = getVariablesForCollection(theme.id);
          const extensionDocumentVariables = [
            ...themeVariables,
            ...extensionVariables,
          ];
          validateModeCombination(
            [...rootVariables, ...extensionVariables],
            activeModes,
            tokenNameById,
            resolveVariable,
          );

          const tokens = createCollectionModeTokens(
            extensionDocumentVariables,
            activeModes,
            tokenNameById,
            resolveVariable,
            overrides,
          );
          const fileName = `theme.${extensionSlug}.${toModeSlug(extensionMode.name)}.tokens.json`;
          const existingFile = outputFiles.get(fileName);
          if (
            existingFile &&
            JSON.stringify(existingFile.tokens) !== JSON.stringify(tokens)
          ) {
            throw new Error(
              `Theme extension "${entry.name}" mode "${extensionMode.name}" has values that depend on another collection mode.`,
            );
          }
          if (!existingFile) {
            outputFiles.set(fileName, {
              fileName,
              collection: entry.name,
              mode: extensionMode.name,
              tokens,
            });
          }
        }
      }
    }
  }

  const collectionOrder = new Map(
    allCollectionEntries.map(({ name }, index) => [name, index]),
  );
  return [...outputFiles.values()].sort((left, right) => {
    const collectionOrderDifference =
      (collectionOrder.get(left.collection) ?? 0) -
      (collectionOrder.get(right.collection) ?? 0);
    if (collectionOrderDifference !== 0) {
      return collectionOrderDifference;
    }

    const modes = allCollectionEntries.find(
      ({ name }) => name === left.collection,
    )?.collection.modes;
    return (
      (modes?.findIndex((mode) => mode.name === left.mode) ?? 0) -
      (modes?.findIndex((mode) => mode.name === right.mode) ?? 0)
    );
  });
}
