import { readdir } from "node:fs/promises";
import path from "node:path";
import { TOKENS_DIR } from "../src/constants";
import { buildCssColorTokens } from "../src/buildCssColorTokens";
import { buildJsColorTokens } from "../src/buildJsColorTokens";
import { buildJsonColorTokens } from "../src/buildJsonColorTokens";
import { buildScssColorTokens } from "../src/buildScssColorTokens";
import { categorizeColorTokenFiles } from "../src/colorTokenFiles";

async function build(): Promise<void> {
  const tokenDirectory = path.resolve(process.cwd(), TOKENS_DIR, "color");
  const entries = await readdir(tokenDirectory, { withFileTypes: true });
  const tokenFiles = categorizeColorTokenFiles(
    entries.filter((entry) => entry.isFile()).map((entry) => entry.name),
  );

  await buildScssColorTokens(tokenFiles);
  await buildCssColorTokens(tokenFiles);
  await buildJsonColorTokens(tokenFiles);
  await buildJsColorTokens(tokenFiles);
}

build().catch((error: unknown) => {
  console.error("Color token build failed:", error);
  process.exitCode = 1;
});
