# 🛠️ Queensland Government Design System - Design tokens

## 📖 On this page:

- 🎨 [What are 'design tokens'](#what-are-design-tokens)
- 🚀 [Getting started](#getting-started)
  - 📦 [Install & build](#install--build)
  - ✅ [Running tests](#run-tests)
  - 🔄 [Fetching Figma variables](#fetching-figma-variables)
  - ⚙️ [Continuous integration](#continuous-integration)
- 🧩 [Extending design tokens](#extending-design-tokens)
  - ✏️ [Create your own theme](#create-your-own-theme)
  - 📁 [Files to update](#files-to-update)
  - 🛠️ [After creating a custom theme](#after-creating-a-custom-theme)
- 🔄 [Tokens Studio integration](#tokens-studio-integration)
- 📚 [Additional resources](#additional-resources)
- 📦 [Publishing](#publishing)

---

<a id="what-are-design-tokens"></a>

## 🎨 What are 'design tokens'?

> “A Style Dictionary uses design tokens to define styles once and use those styles on any platform or language. It provides a single place to create and edit your styles, and exports these tokens to all the places you need.”  
> — _Amazon_

Design tokens are the single source of truth for your product’s visual style, they capture design decisions such as:

- 🎨 **Colours** (primary, secondary, background, border)
- 🔠 **Typography** (font families, weights, sizes, line heights)
- 📐 **Spacing** (margins, paddings, gaps)
- 🧱 **Components** (border radius, shadows, z-index)

These tokens are used to ensure **consistency** across multiple platforms and UI libraries (web, iOS, Android, emails, PDFs, etc.) without duplicating style logic in each codebase.

This repository implements **design tokens** using [Amazon’s Style Dictionary](https://github.com/amzn/style-dictionary), which compiles token definitions (stored in platform-agnostic JSON files) into platform-specific formats such as:

- ✅ SCSS variables
- ✅ CSS custom properties (`--tokens`)
- ✅ JavaScript constants
- ✅ JSON files for use in Figma, Storybook, or frontend frameworks

### 🧠 Why use Design Tokens?

- 🔁 **Consistency**: One change updates all platforms
- 🧩 **Scalability**: Add themes without rewriting UI
- 🤝 **Collaboration**: Designers and developers share a common language
- 🛡️ **Governance**: Enforce brand guidelines automatically

This package serves as the **Queensland Government’s baseline design token system**, and is intended to be:

- ✅ Extended per department/project
- ✅ Versioned and built into pipelines
- ✅ Source-controlled for audit and collaboration

---

<a id="getting-started"></a>

## 🚀 Getting started

<a id="install--build"></a>

### 📦 Install & build

Use Node.js 26.14.0 or later. NVM is highly recommended to manage installed node versions.

- [nvm](https://github.com/nvm-sh/nvm)
- [nvm for Windows](https://github.com/nvm-windows/nvm)

The required node version is stored in `.nvmrc` file. NVM users can install and use this version with the following commands:

```bash
nvm install
nvm use
```

NVM for windows users use the following:

```bash
nvm install $(cat .nvmrc)
nvm use $(cat .nvmrc)
```

Install and build the project once correct node version is running.

```bash
npm install
npm run build
```

<a id="run-tests"></a>

### ✅ Running tests

```bash
npm run test
```

<a id="fetching-figma-variables"></a>

### 🔄 Fetching Figma variables

The local variables endpoint requires a Figma file key and an access token with
`file_variables:read` permission. Copy `.env.example` to `.env` and replace its
placeholder values, then run the fetch command:

```bash
cp .env.example .env
# Edit .env and set FIGMA_FILE_KEY and FIGMA_ACCESS_TOKEN
npm run tokens:sync
```

The command saves the unmodified API response to
`figma-exports/figma-variables.local.json`. The `.env` file is gitignored; do not commit credentials or add them
to source files. Any environment variables already set in the process take
precedence over values in `.env`.

Normalize the saved response into one DTCG color document per collection mode:

```bash
npm run tokens:normalise
```

Generated documents are written to `tokens/color/`, for example
`base.tokens.json`, `theme.light.tokens.json`, and `palette.default.tokens.json`.
Local collections extending `Theme` are included as alternate Theme documents, for example
`theme.qld-gov-legacy.light.tokens.json`.
Direct color aliases remain references.
Composed colors (A Figma color type composed of a color value plus opacity) retain their color reference and store Figma's opacity
percentage in a QGDS DTCG extension for the later Style Dictionary build to
apply after resolving the color reference. The command validates all mode
combinations before writing output.

Validate the generated DTCG token files in `tokens/color/`, including values,
names, aliases, cycles, and every Theme/Palette mode combination:

```bash
npm run tokens:validate
```

Build all platform outputs from the normalized files:

```bash
npm run build
```

The build validates the token files before generating outputs.

The build discovers Base, Theme, and Palette files in `tokens/color/`. It writes
Base once, one Theme module per theme mode and extension, and one Palette module
per palette mode for each Theme combination under `dist/scss/color/`. Generated
Theme and Palette modules use Sass `@use` statements to keep token aliases as
variable references.

The CSS build writes selector-scoped partials to `dist/css/`: one
`_color-theme.<extension>.css` per Theme variant (using
`_color-theme.default.css` for the root Theme), and one
`_color-palette-<mode>.css` per Palette mode. Palette partials are built once
and reused across Theme variants. It also assembles consumer bundles:
`qgds-color.css` for the root Theme and
`qgds-color.<extension>.css` for each extension. Each bundle contains Theme and
Palette variables, but not Base variables.

Theme aliases to Base are resolved; Palette references to Theme remain CSS
custom-property references. The light Theme is the root default, the dark Theme
is used by `prefers-color-scheme: dark`, and explicit
`data-qgds-theme="<mode>"` or `.qgds-theme-<mode>` selectors take precedence.
The default Palette is scoped to `:root` and `.qgds-palette-default`; other
Palettes use `.qgds-palette-<mode>`.

The JSON build writes one DTCG file per Theme mode to `dist/json/`, for example
`color-theme.light.json` and `color-theme.dark.json`. Theme extensions add
their name to the filename, for example
`color-theme.qld-gov-legacy.light.json`. Each file contains Theme and Palette
tokens at the root. Palette names are inserted after `color` in each token
name; for example, `color-background-success` becomes
`color-bold-background-success`. Base references are resolved and Base tokens
are omitted. Composed-color references are resolved, their opacity is applied
to the resolved color alpha, and the QGDS composition extension is omitted.
The root `$type: "color"` applies to every token in the file.

The JavaScript build writes one ESM module per Theme mode to `dist/js/`, for
example `color-theme.light.mjs`. Theme extensions are included in the filename,
as in `color-theme.qld-gov-legacy.light.mjs`. Each module exports individual
camelCase color constants with hex values, no QGDS prefix, and Palette names
included in the token names.

A fetch starts a fresh structured JSON Lines log at
`logs/figma-pipeline.jsonl`. The log records pipeline stages, counts, and warnings such as
deleted-but-referenced variables and unresolved aliases.

<a id="continuous-integration"></a>

### ⚙️ Continuous integration

```bash
npm ci
npm test
```

`npm ci` runs the package's `prepare` script, which validates the tokens and
builds the outputs before the tests run.

---

<a id="extending-design-tokens"></a>

## 🧩 Extending Design Tokens

<a id="create-your-own-theme"></a>

### ✏️ Create your own theme

You can fork this repository and create your own theme by extending the design tokens.

1. **Fork this repo**
2. **Switch to the example branch** for guidance:

```bash
git checkout custom-tokens-and-themes-example
```

Your forked files will remain untouched when pulling updates from the upstream repo.

---

<a id="files-to-update"></a>

### 📁 Files to update

To register a custom theme, update the following:

- `./$metadata.json`
- `./$themes.json`

📌 See the `custom-tokens-and-themes-example` branch for examples.

---

<a id="after-creating-a-custom-theme"></a>

### 🛠️ After creating a custom theme

Run the following to validate:

```bash
npm run build
npm run test
npm run build:package
```

✅ You should see no errors.

---

<a id="additional-resources"></a>

## 📚 Additional resources

- 📘 [Style Dictionary Documentation](https://github.com/amzn/style-dictionary)
- 🔧 [Style Dictionary Transforms for Tokens Studio](https://github.com/tokens-studio/sd-transforms)
- ✅ [Sotec Solutions Online Design Token Validator](https://designtoken-validator.sotec-solutions.com/)

---

<a id="publishing"></a>

## 📦 Publishing

There are **two publish subsystems**:

1. To [npmjs.com](https://www.npmjs.com/)
2. To the GitHub repository package registry

Ensure you are authenticated correctly before publishing.

---
