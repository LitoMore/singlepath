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
node scripts/singlepath.ts convert fixtures/layers.svg -o layers.svg --preview layers.png
```

`convert` defaults to `--strategy auto` and needs no strategy confirmation. You can run it directly. If you run `inspect` first and it exits 2 solely because it found multiple paints, proceed with `convert`.

For `layers.svg`, look for `"strategy": "gap"`, `"gapMode": "layered"` and `"gap": 0.5` in the JSON report. For Cutout, `color` lists the removed paint or paints. The `auto` object gives a reason, confidence and scores for successful candidates. A successful conversion exits 0 even when `auto.confidence` is `low`. Check the preview at the intended size.

Use `--gap` to compare both placements at a different width. To set `--color` yourself, specify `--strategy cutout`. To set `--gap-mode`, specify `--strategy gap`. The `--monochrome` alias forces Union and conflicts with an explicit `--strategy auto`.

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

`alphaDifference` measures the change from the fitted source, including changes in opacity. `optimizationDifference` measures the error after the chosen design is applied. Union checks against a rendering with every visible paint made opaque. Cutout and Gap check against their unrounded edited geometry. Always review the preview at the target size.

Without `-o`, `convert` writes SVG to stdout and the JSON report to stderr. Run `node scripts/singlepath.ts --help` for all options.

| Exit code | Meaning |
| --- | --- |
| `0` | The command succeeded. |
| `1` | Input was invalid, a file operation failed or a check failed. |
| `2` | The artwork needs review. Read the reason or the `skipped` entries in the report. |
