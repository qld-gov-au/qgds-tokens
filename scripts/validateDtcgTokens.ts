import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { TOKENS_BUILD_DIR } from "../src/constants";
import {
  readLastPipelineLogEntry,
  writePipelineLog,
} from "../src/pipelineLogger";
import { validateDtcgColorDocuments } from "../src/validateDtcgColors";

const tokenDirectory = path.resolve(process.cwd(), TOKENS_BUILD_DIR, "colors");

/**
 * Validates the generated DTCG token files without modifying them.
 *
 * @throws {Error} If files cannot be read or validation fails.
 */
async function validateSavedDtcgTokens(): Promise<void> {
  let runId: string = randomUUID();
  let stage = "token-validation";

  try {
    const lastLogEntry = await readLastPipelineLogEntry();
    if (
      lastLogEntry?.stage === "complete" &&
      lastLogEntry.message === "Figma color normalization completed."
    ) {
      runId = lastLogEntry.runId;
    }

    await writePipelineLog({
      runId,
      stage,
      level: "info",
      message: "DTCG token validation started.",
      details: { inputPath: path.relative(process.cwd(), tokenDirectory) },
    });

    const fileNames = (await readdir(tokenDirectory))
      .filter((fileName) => fileName.endsWith(".tokens.json"))
      .sort();
    const files = await Promise.all(
      fileNames.map(async (fileName) => {
        const filePath = path.join(tokenDirectory, fileName);
        let document: unknown;
        try {
          document = JSON.parse(await readFile(filePath, "utf8"));
        } catch (error: unknown) {
          const message =
            error instanceof Error ? error.message : String(error);
          throw new Error(`Could not parse ${fileName}: ${message}`);
        }
        return { fileName, document };
      }),
    );
    const result = validateDtcgColorDocuments(files);

    stage = "complete";
    await writePipelineLog({
      runId,
      stage,
      level: "info",
      message: "DTCG token validation completed.",
      details: {
        inputPath: path.relative(process.cwd(), tokenDirectory),
        ...result,
      },
    });

    console.log(
      `Validated ${result.fileCount} DTCG token files (${result.tokenCount} tokens, ${result.modeCombinationCount} Theme/Palette mode combinations).`,
    );
  } catch (error: unknown) {
    try {
      await writePipelineLog({
        runId,
        stage,
        level: "error",
        message: "DTCG token validation failed.",
        details: {
          errorType: error instanceof Error ? error.name : "UnknownError",
          errorMessage: error instanceof Error ? error.message : String(error),
        },
      });
    } catch (loggingError: unknown) {
      console.error(
        "Could not write the validation failure log:",
        loggingError,
      );
    }
    throw error;
  }
}

validateSavedDtcgTokens().catch((error: unknown) => {
  console.error("DTCG token validation failed:", error);
  process.exitCode = 1;
});
