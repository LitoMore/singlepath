# Contributing to Singlepath

Use Node.js 22.18 or later. Run commands from the repository root. The CLI and the `web` workspace share one npm lockfile.

## Run the browser app

Install the development dependencies and start Vite.

```sh
npm ci
npm run dev -w web
```

Open the URL Vite prints. The editor and strategy guide start with [Launch](fixtures/launch.svg). Auto should pick Mixed and preserve both the open window and the gap between the flames. This installation also includes the CLI, tests and lint tools.

The React worker and the npm browser build share `web/src/browser.ts` for conversion and `splitAreas`. Both use PathKit and resvg WebAssembly. The npm entry also exports `splitAreasCanvas` from `web/src/browser-canvas.ts`, which pairs PathKit with `OffscreenCanvas`. The Node.js and browser builds of Skia can serialize curves differently, so compare rendered icons when checking changes across runtimes.

## Run the CLI

If you only need the CLI or the agent skill, install the runtime dependencies with the following command. Skip this step if you already ran `npm ci` for development.

```sh
npm ci --workspaces=false --omit=dev --ignore-scripts
```

Node runs the TypeScript sources directly. Check the installation with `node scripts/singlepath.ts --help`, then try the [CLI examples](references/cli.md).

To install the [agent skill](SKILL.md), place the project in a directory named `singlepath` under your agent's skills directory. Keep the scripts, profiles, references and dependencies together. Include `fixtures/` to run the documented examples.

## Check changes

Use the full `npm ci` installation for development.

```sh
npm run check
```

This runs XO, strict TypeScript checks for the CLI and web app, and the test suite. Use `npm run lint -- --fix` to apply automatic fixes.

The [CI workflow](.github/workflows/ci.yml) runs these checks and builds both the npm package and the web app with the latest Node.js release on pull requests and pushes to `main`. To check a branch before opening a pull request, select **Actions → CI → Run workflow**.

For geometry changes, compare the source and result at the intended icon size. The [monochrome guide](references/monochrome.md) describes what to look for in each treatment.

For changes to Mixed, check both [Launch](fixtures/launch.svg) across two regions and [Ladybug](fixtures/ladybug.svg) within one region. The strategy guide uses the actual Union, Cutout and Mixed paths from **Compare**. When changing a [single-region example](references/monochrome.md#combine-treatments-with-mixed), check its entry in [the animation sequences](web/src/strategy-sequences.ts). The reveal masks use fitted 24-unit coordinates. Replay **Decision** and check that the final frame matches the Mixed preview.

## Build locally

| Command | Result |
| --- | --- |
| `npm run build` | Build the CLI, Node.js API, declarations and browser modules. This also runs before npm packs the project. |
| `npm run test:browser` | Test the built browser export and the React editor in locally installed Google Chrome after `npm run build`. |
| `npm run build -w web` | Build the static site in `web/dist/`. |
| `npm run preview -w web` | Serve the built site locally. |

The package root selects `dist/browser.js` for the browser condition. Keep it together with `dist/browser-canvas.js` and `dist/browser-full.js` when serving the modules directly. The Canvas module embeds PathKit. The full module reuses that geometry code and embeds resvg. The site build serves both WASM files separately.

When changing the browser API, check `browser.d.ts` and run the browser tests. They cover conditional resolution, offline conversion, previews and splitting. A Vite consumer imports only `splitAreasCanvas` and verifies that one WASM binary remains.

The Areas editor and **How sorting works** dialog share the [ordering logic](scripts/area-order.ts). When changing it, check [the formulas and examples](references/area-order.md) and [geometry tests](test/areas.test.ts). The [browser tests](test/browser.ts) also run the editor against a local Vite server and check color retention, exports and the guide’s ring and grid examples.

## Update the cover and sharing images

The README cover uses Launch. The Open Graph and GitHub social previews use Layers. The [artwork notes](assets/cover.prompt.md) include conversion commands and PNG export steps. Check updated images at thumbnail size and keep the sharing descriptions in `web/index.html` in sync.

## Deploy to GitHub Pages

In the repository's **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.

The [Pages workflow](.github/workflows/pages.yml) publishes `web/dist/` when a push to `main` changes the web workspace, shared conversion code, profiles, SVG fixtures, root npm files, shared TypeScript configuration or the workflow itself.

To redeploy the same revision, open **Actions → Deploy to GitHub Pages → Run workflow** and select `main`.
