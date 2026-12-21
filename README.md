![Singlepath](assets/cover.svg)

Convert an SVG icon into one monochrome `<path>`. Compare the result with the original at icon size to catch missing details before you export.

## Try it in the browser

[Open Singlepath](https://litomore.github.io/singlepath/), then drop in an SVG, paste markup, import a URL or choose **Pick from Iconify** to search or browse icon sets. Local files stay in your browser. The picker contacts Iconify for searches and icons. URL imports contact the source host, and shared links include the source URL and your settings.

Try **Import SVG → layers**. Switch between three ways to handle color boundaries.

| Option | What happens to the stacked shapes |
| --- | --- |
| **Union** | All three shapes merge into a solid silhouette. |
| **Cutout** | Selected colors become transparent. |
| **Gap** | A narrow opening separates the layers. |

Try **Import SVG → duotone** to see a camera with a 20% fill. Singlepath outlines its strokes automatically. **Original** preserves transparency. **Union** turns all visible paints solid. Use **Cutout** to remove the faint fill and keep the lens and outline. The CLI accepts the paint keys from `inspect`, for example `--strategy cutout --color 'currentColor@0.2'`.

Check the edges at 16 px. Copy the SVG or path data to your clipboard, or download the file. See [Choosing a monochrome treatment](references/monochrome.md) for help with gradients, cutouts and gap placement.

### Color individual areas

Choose **Import SVG → bloom**, then open **Areas** under **Output**. **Auto** numbers the twelve petals clockwise from the top. Select a thumbnail or click a petal to change its fill or copy its path. Switching **Order** keeps each color on its shape.

Watch [How sorting works](https://litomore.github.io/singlepath/#how-sorting-works) to see why Singlepath numbers petals clockwise and squares by row. Try **Move a dot → Check** and switch between **1.25** and **1.30** to see the decision change.

Download **Colored SVG** to save your colors. **Paths JSON** contains only the ordered path strings. The **SVG** and **Path data** tabs keep the monochrome result. Shared links include conversion settings but omit area colors and order.

## Use the agent skill

Point your agent at [SKILL.md](SKILL.md) or [install the skill](CONTRIBUTING.md#run-the-cli). Give it an SVG and a target size.

> Use $singlepath to convert mark.svg for a 16 × 16 toolbar with one unit of padding. Show me the difference and flag any details that need my input.

## Use the CLI

For scripts and batch workflows, install Singlepath with `npm install singlepath` or run it directly with `npx`. The CLI requires Node.js 22.18 or later.

```sh
npx singlepath convert mark.svg -o icon.svg --preview review.png
npx singlepath validate icon.svg
```

See the [CLI guide](references/cli.md) to compare multicolor drafts and read the difference report.

## Use the browser API

Use `singlepath` in both Node.js and browser projects. Replace older imports from `singlepath/browser` with `singlepath`. Bundlers that select the `browser` condition load the browser implementation for ES modules and module workers. Node.js uses its native implementation.

```js
import {convert, loadProfile, validate} from 'singlepath';

const source = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/></svg>';
const profile = loadProfile('simple-icons');
const {output, report} = convert(source, profile, {title: 'Circle'});
validate(output, profile);
```

The module initializes its embedded WebAssembly on import using top-level `await`. Conversion runs synchronously and releases its native paths automatically. Use a worker for batches. The browser loads the built-in `generic`, `compact` and `simple-icons` profiles. For a custom profile, pass the settings object directly.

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
| `auto` | Clockwise for regular rings, otherwise in reading order |
| `clockwise`, `counterclockwise` | Start nearest the top, follow the chosen direction and finish with the center |
| `reading` | Top to bottom, left to right within a row |

Each string in `parts` can be drawn with its own fill. Holes stay with the surrounding shape. Keep the source artwork if you need to restore colors or boundaries lost during union. See [How Singlepath orders areas](references/area-order.md) for the formulas and worked examples.

## Adopt Singlepath in an icon library

The default profile fits a 24 × 24 canvas. Use [a built-in profile](references/cli.md#choose-a-profile) or define your own using the [Singlepath specification](references/specification.md).

## Contributing

See the [contributing guide](CONTRIBUTING.md) to set up the project and test your changes.

## License

MIT
