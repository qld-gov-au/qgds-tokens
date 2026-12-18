# AGENTS.md

# Project Overview

This package converts Queensland Government Design System (QGDS) Figma color
variables into DTCG JSON tokens and generates SCSS, CSS, JSON, and JavaScript
consumer outputs.

## Tech stack

- TypeScript
- Node.js 26.14.0
- Style Dictionary
- jest

Use Node.js 26.14.0 or later and npm. The required runtime is in `.nvmrc`.

## Commands

- Install: `npm ci`
- Validate and build: `npm run build`
- Run tests: `npm test`
- Check formatting: `npm run format:check`
- Clean generated output: `npm run clean`

## Figma and token pipeline

See [Syncing Figma Variables](README.md#-syncing-figma-variables)

## Repository map

- `src/* - Core implementation
- `src/sd.config.ts` - Style Dictionary platform configurations
- `src/sd.formats.ts` - custom Style Dictionary formats
- `src/sd.transforms.ts` - custom Style Dictionary transforms
- `src/pipelineLogger.ts` - JSON Lines pipeline logging
- `scripts/` - npm pipeline entry points
- `test/` - Jest unit tests
- `tokens/` - normalized DTCG token source
- `.github/workflows/` - CI and release automation

## Code conventions

- TypeScript is strict; prefer explicit types and existing exported types.
- Use Node.js ES modules and NodeNext resolution as configured in `tsconfig.json`.
- Keep functions focused and pure when practical.
- Use Prettier for formatting; avoid unrelated reformatting.
