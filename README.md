![Singlepath converts a blue rocket into a navy path with an open window and separated flames.](assets/cover.svg)

Convert an SVG icon into one monochrome `<path>`. Compare the result with the original at icon size to catch missing details before you export.

## Try it in the browser

[Open Singlepath](https://litomore.github.io/singlepath/), then drop in an SVG, paste markup, import a URL or choose **Pick from Iconify** to search or browse icon sets. Local files stay in your browser. The picker contacts Iconify for searches and icons. URL imports contact the source host, and shared links include the source URL and your settings.

The editor opens with **Launch**. **Auto-select strategy** picks **Mixed** to preserve the rocket’s round window and the curved edge between its two flames. Hover over the switch for the reason and confidence.

| Option | What happens to Launch |
| --- | --- |
| **Union** | The window fills in and the flames merge. |
| **Cutout** | The window opens up, but the flames merge. |
| **Gap** | The flames stay separate and a thin ring surrounds a solid window. |
| **Mixed** | Cutout opens the window and Layered Gap separates the flames. |

Adjust **Gap width** with Mixed selected to change the space between the flames. The editor starts at 0.5 units. Set it to 0.8 to match the cover. Select a preview to switch to manual control. **Reset** turns automatic selection back on. Try **Import SVG → layers** to compare gap placements on stacked shapes.

Open [How strategy selection works](https://litomore.github.io/singlepath/#how-strategy-selection-works) next to **Auto-select strategy**. Try **Move a shape** and drag the circle into the square. Compare the previews, select a score to see its breakdown and open **Show math** for the formulas.

Select **Ladybug → Decision** to see Mixed work inside one connected region. Cutout opens six spots, then Layered Gap separates the head and wings. Stay on **Decision** and switch to **Mushroom**, **Gamepad**, **Camera** or **Fox** to replay the steps with a different icon. All five [single-region examples](references/monochrome.md#combine-treatments-with-mixed) are available under **Import SVG**.

Try **Import SVG → duotone** to see a camera with a 20% fill. Singlepath outlines its strokes automatically. **Original** preserves transparency. **Union** turns all visible paints solid. Use **Cutout** to remove the faint fill and keep the lens and outline. The CLI accepts the paint keys from `inspect`, for example `--strategy cutout --color 'currentColor@0.2'`.

Check the edges at 16 px. Copy the SVG or path data to your clipboard, or download the file. See [Choosing a monochrome treatment](references/monochrome.md) for help with gradients, cutouts and gap placement.

### Edit individual regions

On a multicolor icon, choose **Edit regions** beside **Auto-select strategy**. Select a part of the original artwork or use the region list. For example, select the flames in Launch and change **Gap width** to 0.8. The window keeps its Cutout treatment. In a region with three or more paints, choose **Mixed** to edit both the cutout paints and the gap settings. Leave at least two paints for Gap. Check the live result at 16, 24 and 32 px.

**Auto** restores the selected region. **Reset all** restores all recommendations in the draft. **Cancel** discards the draft. **Done** saves your edits as a **Custom** preview next to the original. Select it to copy or download the edited path. You can compare other strategies and return to Custom. **Mixed** stays at the far right when available.

Region edits stay in this page. Changing the source, profile or precision, or choosing **Reset** clears them. Shared links omit region edits. For a reusable JSON plan, see [Edit a conversion plan](#edit-a-conversion-plan).

### Color individual areas

Choose **Import SVG → bloom**, then open **Areas** under **Output**. **Auto** numbers the twelve petals clockwise from the top. Select a thumbnail or click a petal to change its fill or copy its path. Switching **Order** keeps each color on its shape.

Watch [How sorting works](https://litomore.github.io/singlepath/#how-sorting-works) to see why Singlepath numbers petals clockwise and squares by row. Try **Move a dot → Check** and switch between **1.25** and **1.30** to see the decision change.

Download **Colored SVG** to save your colors. **Paths JSON** contains only the ordered path strings. The **SVG** and **Path data** tabs keep the monochrome result. Shared links include conversion settings but omit area colors and order.

## Use the agent skill

Point your agent at [SKILL.md](SKILL.md) or [install the skill](CONTRIBUTING.md#run-the-cli). Give it an SVG and a target size. For multicolor icons, the skill uses automatic selection unless you specify a treatment or ask to compare drafts.

> Use $singlepath to convert fixtures/launch.svg to one monochrome path. Compare the window and flames at 16 px and explain which treatment preserves both details.

## Use the CLI

For scripts and batch workflows, install Singlepath with `npm install singlepath` or run it directly with `npx`. The CLI requires Node.js 22.18 or later.

```sh
npx singlepath convert mark.svg -o icon.svg --preview review.png
npx singlepath validate icon.svg
```

`convert` defaults to `--strategy auto`. It selects a treatment and writes the result without asking for confirmation. The JSON report lists the chosen treatment in `strategy` and the scores, confidence and reason in `auto`. To override the choice, specify `--strategy mixed`, `--strategy union`, `--strategy cutout --color COLOR` or `--strategy gap`.

The [CLI guide](references/cli.md#edit-a-conversion-plan) shows how to save an editable plan, reproduce the Launch cover, [apply Mixed within one region](references/cli.md#combine-treatments-in-one-region) and compare drafts.

## Use the browser API

Use `singlepath` in both Node.js and browser projects. Replace older imports from `singlepath/browser` with `singlepath`. Bundlers that select the `browser` condition load the browser implementation for ES modules and module workers. Node.js uses its native implementation.

`convert(source, profile)` selects a strategy automatically, just like `convert(source, profile, {strategy: 'auto'})`. Read `report.strategy` for the chosen treatment and `report.auto` for the reasoning. For Mixed, `report.regions` lists the source bounds, paints and treatment of each connected region.

```js
import {convert, loadProfile, validate} from 'singlepath';

const source = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>';
const profile = loadProfile('simple-icons');
const {output, report} = convert(source, profile, {title: 'Circle'});
validate(output, profile);
```

The module initializes its embedded WebAssembly on import using top-level `await`. Conversion runs synchronously and releases its native paths automatically. Use a worker for batches. The browser loads the built-in `generic`, `compact` and `simple-icons` profiles. For a custom profile, pass the settings object directly.

### Edit a conversion plan

Call `convert` directly for automatic conversion. For more control, `inspect(svg)` describes source elements, paints and strokes, while `analyze(svg, profile)` recommends a treatment for each connected region. For example, Launch has four painted parts and two regions. This function widens gaps without knowing either count.

```js
import {analyze, convert, loadProfile} from 'singlepath';

function widenGaps(svg) {
  const profile = loadProfile();
  const plan = analyze(svg, profile);
  for (const region of plan.regions) {
    if ('gap' in region) {
      region.gap = 0.8;
    }
  }
  return convert(svg, profile, {plan});
}
```

The package exports the TypeScript types `Plan` and `PlanRegion`. Use `region.box` and `region.paints` to locate a feature. You can change its strategy, cutout colors, gap width or placement. Keep the original SVG and profile for replay. See the [plan fields and CLI examples](references/cli.md#edit-a-conversion-plan).

## Style disconnected areas

Pass the normalized path's `d` string and the square canvas size (24 by default) to `splitAreas` or `splitAreasCanvas`.

```js
import {splitAreas} from 'singlepath';

const path = 'M14 0H24V24H14ZM0 0H10V24H0Z';
const parts = splitAreas(path); // Left rectangle first, then right.
```

Both functions use the same geometry and ordering. `splitAreas` checks the result with resvg, as the web editor does. `splitAreasCanvas` uses `OffscreenCanvas` in browsers and the included `@napi-rs/canvas` dependency in Node.js. Both check the silhouette at 512 × 512 pixels regardless of screen density. Antialiasing can cause a path near the 0.5% error threshold to trigger `Review` in one renderer and pass in another.

For a smaller browser bundle, import only the Canvas splitter. A bundler with tree shaking can omit resvg when no other import needs it. PathKit WebAssembly still handles geometry.

```js
import {splitAreasCanvas} from 'singlepath';

const parts = splitAreasCanvas('M14 0H24V24H14ZM0 0H10V24H0Z');
```

For large Node.js batches, yield to the event loop between groups of icons so native pixel buffers can be released.

Both splitters and the web editor default to `auto`. To choose a direction, pass a third argument such as `splitAreas(path, 24, {order: 'counterclockwise'})`.

| Order | How areas are numbered |
| --- | --- |
| `auto` | Within each group, clockwise for regular rings and reading order otherwise |
| `clockwise`, `counterclockwise` | Start nearest the top, follow the chosen direction and finish with the center |
| `reading` | Top to bottom, left to right within a row |

Each string in `parts` can be drawn with its own fill. Holes stay with the surrounding shape. After that shape, the splitter visits each occupied hole in order, keeping all the islands inside it together. Keep the source artwork if you need to restore colors or boundaries lost during union. See [How Singlepath orders areas](references/area-order.md) for the formulas and worked examples.

## Adopt Singlepath in an icon library

The default profile fits a 24 × 24 canvas. Use [a built-in profile](references/cli.md#choose-a-profile) or define your own using the [Singlepath specification](references/specification.md).

## Contributing

See the [contributing guide](CONTRIBUTING.md) to set up the project and test your changes.

## License

MIT
