# Singlepath specification 0.1

This draft defines a portable SVG file and a conversion check. A library selects a profile and documents its own naming, licensing and review rules separately.

## File requirements

An untitled 24-unit icon can be as small as this square.

```svg
<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M0 0H24V24H0Z"/></svg>
```

The corresponding annotated file uses an image role and a title.

```svg
<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>Square</title><path d="M0 0H24V24H0Z"/></svg>
```

| Rule      | Requirement                                                                                                                                                                                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| CORE-001  | One SVG root, an optional title, then exactly one self-closing path with only a valid `d` attribute. Separate islands and holes may use multiple subpaths. Use the default nonzero fill rule.                                                                      |
| CORE-002  | The filled path must have positive width and height and visible coverage in a 512 × 512 render.                                                                                                                                                                    |
| TITLE-001 | Include a nonempty title if required. Include `role="img"` exactly when a title exists. Escape `&`, `<` and `>` in title text.                                                                                                                                     |
| SER-001   | Write UTF-8 with the element and attribute order above, double quotes, no XML declaration, extra markup, indentation or trailing newline. Change both viewBox dimensions to the profile size.                                                                      |
| NUM-001   | No negative zero. Limit decimal places to `maxPrecision`. Exponents require explicit profile support and count toward effective decimal precision.                                                                                                                 |
| GEO-001   | Measure path bounds including curve extrema. Round each dimension and center coordinate to three decimal places. The longest side must equal `size - 2 × padding`. The center must be within 0.001 of `size / 2` on each axis. See the compatibility option below. |

## Library profiles

Copy [generic.json](../profiles/generic.json) and pass its edited path to `--profile`. Distances are SVG user units.

| Field                       | Meaning                                                                                                                                                        |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `size`                      | Integer square side from 1 to 16384                                                                                                                            |
| `padding`                   | Inset on each side, at least zero and less than half the side, up to three decimal places                                                                      |
| `precision`, `maxPrecision` | Initial and maximum decimal places, integers from 0 to 8 in ascending or equal order                                                                           |
| `requireTitle`              | Boolean requiring the annotated form                                                                                                                           |
| `encodeUnicode`             | Boolean selecting decimal references for non-ASCII title characters                                                                                            |
| `fit`                       | Optional `longest` by default. The Simple Icons compatibility value `either` accepts either dimension matching the target and warns when the other exceeds it. |
| `allowExponent`             | Optional boolean, false by default. Allows scientific notation in existing paths.                                                                              |

These fields describe the file contract. A library may add an independent repository check. Keep library-specific metadata outside the SVG.

## Monochrome strategies

The web editor enables **Auto-select strategy** on new imports. CLI and API conversions default to `auto` when the caller omits the strategy. A single paint resolves to Union. Different opacity levels of the same color count as separate paints. The `candidates` command proposes drafts for review and records failures under `skipped`. It never selects a winner.

- `auto` compares validated candidates for Mixed (when available), Union, suggested Cutout and both Gap placements. The API accepts `'auto'` in `Options.strategy`. The report's `strategy` always identifies the applied treatment (`mixed`, `union`, `cutout` or `gap`). Only automatic selection adds `auto.scores`, `auto.confidence` and `auto.reason`. See [automatic selection](monochrome.md#automatic-selection).
- `mixed` splits the clipped union into connected regions, keeping holes with their surrounding contours. It uses original paint order and local [boundary and overlap measurements](monochrome.md#automatic-selection) to select a treatment for each region. Mixed applies when a region combines Cutout and Gap or when multicolor regions need different treatments or gap placements. Single-paint islands remain solid. Use the original whole-icon scale for gap widths and refit the combined path once. The report includes `regions` with `box` in source coordinates, `paints`, `strategy` and, where applicable, `color` as a list, `gapMode` or both. A `mixed` region removes the selected visible paints first, then separates the remaining colors within each connected piece. This keeps isolated highlights solid.
- `union` merges all nonzero paint as solid regions, including white. The original `--monochrome` option is an alias.
- `cutout` subtracts the visible regions of all selected paints from the union in one operation. Process the painted layers from top to bottom, masking each by the layers above. Removing a visible region exposes transparency, even when there was another color underneath. Preserve later overpainting. Refit the remaining geometry. The browser and `candidates` suggest removing paints that never reach the outside edge. To estimate this edge, label visible regions by paint on a padded 512 × 512 grid and traverse transparent pixels connected to the frame through shared sides. Ignore enclosed holes. When one paint covers more than half of the exterior, also consider other edge paints that share a boundary with it. Compare their colors with the enclosed paints in Oklab. Represent each paint by the mean of its stop coordinates and the largest distance from this mean to any stop. A solid has radius zero. Include a matching edge paint when the center distance plus both radii is at most 0.06 and both paints are at least 0.14 from the dominant paint after subtracting radii. These thresholds are heuristics. Skip color matching for unresolved `currentColor` values. If every paint touches the exterior, prefer the topmost visible paint covering at most half that edge. Subpixel details can change the suggestion. Apply the selected cutout to the original vector regions. Direct conversion requires at least one `--color`. Repeat it for additional paints. Each selected paint must have a visible region, and at least one visible paint must remain.
- `gap` separates visible regions with a transparent band. The default width is 0.5 output units. Convert that width to source units using the original fitted scale. Miter joins, very close edges and refitting can affect the final width. Check small islands and acute corners visually.

### Editable plans

`inspect(xml)` describes source parts. `analyze(xml, profile, {title, gap})` uses the same validated candidates as Auto. The third argument is optional. Each connected component gets a zero-based ID, source bounds, visible paint keys and a treatment. Plans contain JSON data and can be stored between calls. See [editing a plan](cli.md#edit-a-conversion-plan).

`convert(xml, profile, {plan})` checks the source and profile, restores region order by ID and applies the supplied treatments without ranking candidates again. The plan’s top-level strategy records the original recommendation. The conversion report describes the applied result. A plan can assign different treatments to regions that originally used the same strategy. Each Gap region carries its own width and placement. Each Cutout region selects paints locally. A Mixed region carries both settings and must retain at least two paints. A plan cannot divide a connected component into smaller regions.

In a plan, each `gap` or `mixed` region has a positive `gap` smaller than `size - 2 × padding`. When widths differ, the report omits the top-level `gap`. Read each width from `regions`. For automatic or explicit Mixed conversion without a plan, the top-level `gap` applies to all regions that use gaps.

### Gap placement

- `centered` groups visible regions by color. Subtract the centered strokes of the other colors, each with stroke width equal to the requested gap. Each side of a straight boundary loses half the gap. This is the default for `--strategy gap`, `candidates` and older shared links without a gap mode.
- `layered` follows SVG paint order, with the last paint on top. Keep visible pieces in order even when a color repeats. For each piece, subtract the outlines of higher, differently colored visible pieces. A centered stroke of twice the requested gap places the full width outside the upper piece. Use the original visible contours to avoid compounding cuts across the stack.
- Both modes leave boundaries between matching paints intact. Request review if no neighboring colors can be separated or if the cut erases an entire region being processed.

## Conversion and visual checks

1. Inspect a static source with a viewBox or numeric width and height. The reference implementation accepts groups, paths, rectangles, circles, ellipses, lines, polygons and polylines with supported presentation attributes. Ignore export metadata such as `version` and leave unused definitions unpainted. Expand local `<use>` references to shapes or groups via `href` or `xlink:href`. Stop on external, missing or cyclic references. Resolve paints from presentation attributes, inline styles or simple class selectors. Keep opaque local linear and radial gradients in the source preview. For geometry, treat each referenced gradient as one paint, distinct from its individual stop colors. Require review if any stop is translucent.
2. Resolve inherited paint. Support constant opacity on shapes and groups, inherited fill and stroke opacity, transparent paint, alpha hex and RGB with numeric channels and alpha. In the source preview composite each group before applying its opacity. Ignore fully transparent paint. Identify different effective opacity levels separately using the base paint and its fractional opacity, for example `currentColor@0.2`. For vector operations treat nonzero paint as opaque in drawing order. Outline strokes in local coordinates, apply transforms, and preserve the fill rule of each shape. Resolve `clipPathUnits` in user space or relative to the local object bounding box. Use each clip shape’s `clip-rule`, union siblings and intersect successive clips with the painted outlines. Check the resulting bounds against the viewBox before applying the selected strategy. Appending overlapping paths can cancel areas with opposite winding. White paint is opaque and cannot automatically be interpreted as a hole.
3. Fit proportionally to the available square and center the bounds. Try SVGO path optimization and a rounded fallback at each allowed precision. Recheck the serialized result. Preserve existing conforming input when the title is unchanged.
4. Render the independently fitted source and result at 512 × 512. Sum absolute per-pixel alpha differences and divide by the sum of per-pixel maximum alphas. Record this ratio as `alphaDifference` and show it in the difference panel. For `union`, use an independent rendering of the source with all nonzero paints made solid as the conversion reference. The original preview and `alphaDifference` retain the source transparency. For `cutout`, `gap` and `mixed`, use the fitted, unrounded geometry after the intentional edit. Record the difference from this reference as `optimizationDifference`. Reject an optimization difference above 0.005 or empty coverage. This threshold is a heuristic for review. It cannot detect lost color boundaries or guarantee that tiny details survived.
5. Record the profile and inspect the source, result and difference at high resolution and the intended display size. Approval of the chosen symbol, silhouette and negative space remains a human decision.

`validate` checks a single file. A passing file check alone says nothing about fidelity to a source.

## Reference implementation notes

The converter expands thin strokes at a larger local scale and restores their coordinates before applying the element transforms. It snaps nearly coincident edges before boolean operations. If a stroke union fails the final output checks, the converter can retry with coarser snapping. The output precision limits and silhouette tolerance stay the same on both passes.

### Splitting and ordering areas

The Node.js and browser APIs expose `splitAreas(d, size, {order})` and `splitAreasCanvas(d, size, {order})` from `singlepath`. Supply a normalized nonzero path and the profile's canvas size (default 24). The result is an array of path data strings. A hole stays in its enclosing path with the opposite winding. An independent island inside that hole follows its enclosing area. Both functions render the parts together at 512 × 512 and request review if the alpha difference from the input exceeds 0.005.

`splitAreas` uses resvg for this check. `splitAreasCanvas` uses `@napi-rs/canvas` in Node.js and `OffscreenCanvas` in browsers. Rasterization can affect the review decision near the threshold. Both functions preserve the same geometry and order for accepted paths in a given runtime.

Order occupied holes by their contour centroids, then order the islands in each hole independently. Apply the selected order at every level and finish each subtree before its next sibling. Holes stay in the parent path and receive no index. Ordering changes the sequence of the strings without changing their geometry. Use the returned order when assigning colors. An array index can refer to a different area after a new conversion or a change of order.

#### How Auto chooses an order

The Node.js API, browser API and web editor default to `auto`. Regular rings start near twelve o’clock and run clockwise, with any central area last. Other groups follow reading order. A four-point alignment check distinguishes a ring from the corners of a grid.

See [How Singlepath orders areas](area-order.md) for the centroid formula, ring tests, tolerances and worked examples. These heuristics affect presentation only. Open [How sorting works](https://litomore.github.io/singlepath/#how-sorting-works) to explore the same calculations in the editor.

#### Explicit orders

- `clockwise` and `counterclockwise` skip the regularity checks and follow the requested direction around the group center.
- `reading` groups nearby areas into rows from top to bottom and reads each row from left to right.
