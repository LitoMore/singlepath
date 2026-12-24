# Singlepath CLI

These examples use the [source checkout](../CONTRIBUTING.md#run-the-cli). If you installed the packaged CLI, replace `node scripts/singlepath.ts` with `singlepath` and use your own SVG paths. Choose new filenames and output directories for each run. Singlepath refuses to overwrite existing output.

## Convert and check an icon

```sh
node scripts/singlepath.ts inspect fixtures/ring.svg
node scripts/singlepath.ts convert fixtures/ring.svg -o ring.svg --preview review.png
node scripts/singlepath.ts validate ring.svg
```

Read `review.png` from left to right. It shows the fitted source, the converted icon and the difference. Red marks lost coverage and blue marks added coverage. In this example, the square frame and center dot should stay separate.

To recolor the frame and dot independently, open the converted SVG in the [web editor](../README.md#color-individual-areas) and choose **Areas**. In a Node.js or browser script, import [`splitAreas` or `splitAreasCanvas`](../README.md#style-disconnected-areas) from `singlepath`. The CLI produces the single-path SVG.

## Choose a treatment automatically

```sh
node scripts/singlepath.ts convert fixtures/launch.svg -o launch.svg --preview launch.png
```

`convert` defaults to `--strategy auto` and needs no strategy confirmation. You can run it directly. If you run `inspect` first and it exits 2 solely because it found multiple paints, proceed with `convert`.

For `launch.svg`, look for `"strategy": "mixed"` and `"gap": 0.5` in the JSON report. In `regions`, the rocket body uses `"strategy": "cutout"` with `"color": ["#59dfff"]` and the flames use `"strategy": "gap"` with `"gapMode": "layered"`. The `auto` object gives a reason, confidence and scores for successful candidates. A successful conversion exits 0 even when `auto.confidence` is `low`. Check the preview at the intended size.

Use `--gap` to compare both placements at a different width. To set `--color` yourself, specify `--strategy cutout`. To set `--gap-mode`, specify `--strategy gap`. The `--monochrome` alias forces Union and conflicts with an explicit `--strategy auto`.

## Edit a conversion plan

Use `inspect` for source details and `analyze` to discover regions and their recommended treatments. Omit `-o` to print the plan as JSON.

```sh
node scripts/singlepath.ts analyze fixtures/launch.svg -o launch-plan.json
```

In `launch-plan.json`, find the region whose `strategy` is `gap` and change its `gap` from 0.5 to 0.8. Leave the window’s Cutout region alone. Then apply the plan.

```sh
node scripts/singlepath.ts convert fixtures/launch.svg --plan launch-plan.json -o edited.svg --preview edited.png
node scripts/singlepath.ts validate edited.svg
```

Keep `source`, the recommended top-level `strategy` and each region’s `id`, `box` and `paints` intact. The box uses source coordinates. Region IDs start at zero and stay with their regions when you reorder the list. Edit each region independently.

| Region strategy | Settings |
| --- | --- |
| `union` | Keep all visible paints solid. |
| `cutout` | Set `color` to a nonempty array of exact keys from that region’s `paints`. Leave at least one paint. |
| `gap` | Set a positive `gap` in output units and choose `centered` or `layered` for `gapMode`. |
| `mixed` | Set `color` as for Cutout, leaving at least two paints. Set `gap` and `gapMode` for the remaining shapes. |

Use the same SVG text and profile. If either changes, run `analyze` again. You can override the title with `--title`. Omit `--strategy`, `--monochrome`, `--color`, `--gap` and `--gap-mode` when using `--plan`. Read the applied settings from `report.regions` in the API or `regions` in the CLI report. An edited plan can use different widths in different regions.

## Combine treatments across regions

To reproduce the path used in the README cover, increase the gap to 0.8 output units. The cover applies a navy fill to the exported path.

```sh
node scripts/singlepath.ts convert fixtures/launch.svg --strategy mixed --gap 0.8 -o launch-cover.svg
node scripts/singlepath.ts validate launch-cover.svg
```

Mixed chooses Cutout for the window and Layered Gap for the flames. Read `regions` in the JSON report to see each region's source bounds, paints and treatment. The gap width applies to all gaps. Mixed picks its own paints and gap placements, so omit `--color` and `--gap-mode`.

## Combine treatments in one region

Ladybug uses one connected silhouette. Compare the automatic result with the editable plan.

```sh
node scripts/singlepath.ts convert fixtures/ladybug.svg -o ladybug.svg --preview ladybug.png
node scripts/singlepath.ts validate ladybug.svg
node scripts/singlepath.ts analyze fixtures/ladybug.svg -o ladybug-plan.json
```

In the conversion report, `regions[0]` has `strategy` set to `mixed`, `color` set to `["#1c203c"]` and `gapMode` set to `layered`. The top-level `gap` is 0.5. In the plan, edit `regions[0].gap` to adjust the head and wing seams while keeping all six spots open. See the [plan replay commands](#edit-a-conversion-plan) and [other single-region examples](monochrome.md#combine-treatments-with-mixed).

Mixed is available when one region needs both cutouts and gaps, or when separate multicolor regions need different treatments or gap placements. If the icon does not qualify, explicit Mixed requests exit 2 for review. Auto and `candidates` omit that option. When available, `candidates` writes `mixed.svg` and `mixed.png` alongside the other drafts.

## Compare multicolor drafts

Use `candidates` to compare drafts side by side without selecting a winner. The same color at two opacity levels counts as two paints. Keep the exact keys in `colors`, including suffixes such as `@0.2`. The `translucent` map gives the base paint and effective opacity for each such key.

```sh
node scripts/singlepath.ts candidates fixtures/inset.svg -o designs
```

Open `designs/comparison.png` to compare the source and available drafts at two sizes. The foreground touches the top edge. Union hides it, Cutout leaves a notch and Gap keeps the foreground separate.

Each draft has an SVG and a difference PNG. Check `designs/report.json` for the selected paints, gap settings and any `skipped` strategies. Export your choice with one of these commands.

```sh
node scripts/singlepath.ts convert fixtures/inset.svg --strategy union -o solid.svg
node scripts/singlepath.ts convert fixtures/inset.svg --strategy cutout --color '#eeaa00' -o notch.svg
node scripts/singlepath.ts convert fixtures/inset.svg --strategy gap --gap 0.5 -o separated.svg
```

For stacked shapes, try `--gap-mode layered` with either `convert --strategy gap` or `candidates`. Both default to `centered` with a width of 0.5 output units. To cut out multiple paints, repeat `--color` with the exact values from `inspect`, including gradient references such as `'url(#highlight)'`. See [Choosing a monochrome treatment](monochrome.md) for examples.

## Choose a profile

| Profile | Canvas | Padding | Title |
| --- | --- | --- | --- |
| `generic` (default) | 24 × 24 | 0 | Optional |
| `compact` | 16 × 16 | 1 | Optional |
| [`simple-icons`](simple-icons.md) | 24 × 24 | 0 | Required |

Use the same profile for conversion and validation.

```sh
node scripts/singlepath.ts convert mark.svg --profile simple-icons --title "Example" -o example.svg
node scripts/singlepath.ts validate example.svg --profile simple-icons
```

For your own library, copy [generic.json](../profiles/generic.json), adjust the [profile fields](specification.md#library-profiles) and pass `--profile ./library.json` to both commands.

## Read the report

`alphaDifference` measures the change from the fitted source, including changes in opacity. `optimizationDifference` measures the error after the chosen design is applied. Union checks against a rendering with every visible paint made opaque. Cutout, Gap and Mixed check against their unrounded edited geometry. Always review the preview at the target size.

Without `-o`, `convert` writes SVG to stdout and the JSON report to stderr. Run `node scripts/singlepath.ts --help` for all options.

| Exit code | Meaning |
| --- | --- |
| `0` | The command succeeded. |
| `1` | Input was invalid, a file operation failed or a check failed. |
| `2` | The artwork needs review. Read the reason or the `skipped` entries in the report. |
