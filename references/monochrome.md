# Choosing a monochrome treatment

Start with the feature that makes the mark recognizable at its intended size. Compare the fitted source with each draft, including the small render. A useful recommendation names a detail the reader can check.

| What you see                                                        | Try                            | What to check                                                                                    |
| ------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------ |
| Enclosed marks and adjacent shapes need different treatments        | Mixed                          | Check each opening and any paint that appears in more than one region.                           |
| The outside shape alone identifies the mark                         | Union                          | White is opaque too. Check for a lost symbol, letter or seam inside the silhouette.              |
| A badge encloses a symbol, text outline or other contrasting detail | Cutout                         | Keep the frame continuous where the source has a rim. Look for filled counters and missing dots. |
| One shape overlaps another                                          | Gap with `--gap-mode layered`  | The upper edge stays intact. The full gap comes out of the lower shape.                          |
| Two shapes meet as peers                                            | Gap with `--gap-mode centered` | Each side gives up half the gap. Check narrow tips on both sides.                                |

## Combine treatments with Mixed

The editor and the strategy guide open with **Launch**. You can return to it through **Import SVG → launch**. The blue rocket encloses its cyan window, so Cutout turns the window into an opening. The yellow flame overlaps the orange flame, so Layered Gap trims a narrow band from the orange flame. Both regions keep their relative size and position in one path.

Select **Ladybug** in the strategy guide. In **Boundaries**, compare the closed edges of the spots with the seam between the wings. Open **Decision** and switch examples to see how both treatments work in one connected region.

| Example | What Cutout opens | What Layered Gap separates |
| --- | --- | --- |
| [Ladybug](../fixtures/ladybug.svg) | Six spots | Head and wings, then the two wings |
| [Mushroom](../fixtures/mushroom.svg) | Cap spots, eyes and smile | Cap and stem |
| [Gamepad](../fixtures/gamepad.svg) | Directional pad and buttons | Faceplate and grips |
| [Camera](../fixtures/camera.svg) | Flash, lens ring and reflection | Upper and lower body on either side of the lens |
| [Fox](../fixtures/fox.svg) | Inner ears, eyes, nose, smile and whiskers | Brows and cheeks from the orange fur |

A region is a connected piece of the original solid silhouette. One SVG path can span multiple regions, and several elements can form one region. Mixed chooses a treatment within each region. A color cut out of one region can stay solid in another. Selecting a Cutout paint or Gap mode switches to the corresponding whole-icon treatment. Adjusting **Gap width** while Mixed is selected keeps Mixed active.

### Adjust one region in the browser

Choose **Edit regions** to start from the automatic recommendations or reopen your saved edits. Hover over the original to highlight a connected region. Click or tap it, or select its row in the list. A region can contain several source shapes. Each row shows its outline, visible paints and current treatment.

- **Auto** restores the recommendation for this region. You can keep other regions on manual settings.
- **Union** fills the region with a solid silhouette.
- **Cutout** removes the selected paints only in this region. At least one paint must remain.
- **Gap** provides a local width and a choice of Layered or Centered placement.
- **Mixed** combines both controls for regions with three or more paints. Leave at least two paints for Gap. In the built-in **Fox** example, the eyes and whiskers become openings while gaps follow the brows and cheeks. The isolated highlights stay solid as you widen the gaps. To compare the original Noto design, choose **Pick from Iconify → noto:fox**.

A cutout applies to every visible occurrence of the paint in that region. If an eye and part of the outside edge share a paint, removing it can change the silhouette. Compare the result at 16 px. To treat the eye independently, give it a distinct paint in a copy of the source and analyze it again.

Regions with one visible paint stay solid. If a gap removes a detail, reduce its width or restore Auto. **Done** is available once the current preview passes conversion checks. It returns you to the comparison row with **Custom** selected when there are edits. **Cancel** leaves the previous output intact. To recolor the finished path, use **Output → Areas**.

## Automatic selection

Explore [How strategy selection works](https://litomore.github.io/singlepath/#how-strategy-selection-works) in the editor. Toggle the shared edges and overlap in **Boundaries**, then select a bar in **Score**. The guide runs the converter on built-in examples with the generic profile and a 0.5-unit gap. Your open artwork and settings stay unchanged.

Automatic selection is the default in the editor, CLI and API. Omit the strategy or set it explicitly with `--strategy auto` or `{strategy: 'auto'}`. The editor turns **Auto-select strategy** on for new imports and after **Reset**. Shared links restore the saved strategy. Older links with a source URL and no strategy open in **Gap**.

Selecting a treatment preview, choosing Cutout paints or changing the Gap mode or width switches to manual control. **Auto-select paints** selects Cutout and suggests which paints to remove. Turn **Auto-select strategy** back on to compare all treatments again.

1. Look for shared boundaries on a padded 512 × 512 map of visible paints. Ignore similar shades when both the Oklab distance including gradient radii and the opacity difference are at most 0.06. With no distinct boundary, prefer Union. A detached dot in a transparent hole needs no added gap.
2. Check which boundaries survive the suggested Cutout. Removing both paints loses the separator. Removing a paint that touches transparency can damage a silhouette, including a dot inside a frame.
3. Favor Layered Gap when original paints overlap on more than 1% of the painted pixels. Otherwise favor Centered Gap. Score local contrast around the original boundaries in the 16 px and 24 px previews for both Gap placements and Cutout.
4. Consider Mixed within a region or across regions that need different treatments or gap placements. Regions without distinct shared edges use Union. Look for enclosed paints that contrast with a paint touching transparency. Keep both enclosed paints when they share a distinct edge at least one pixel long at 24 px. Cut out the other candidates. If distinct shared edges remain, choose Gap placement from the overlap of the remaining paints. Give Mixed 75 points plus up to 25 for contrast across the full icon.
5. Rank successful treatments. Confidence compares the winner to the next different treatment, counting both Gap modes as one treatment. A score below 75 or a lead under 5 points gives low confidence. A lead of 15 or more gives high confidence when the score reaches 75. Other results have medium confidence.

Scores are heuristics. Small details, shifted edges after refitting and intentional notches can mislead the comparison. Check the selected preview before export.

## Compare opacity levels

For a duotone icon with a faint fill and a solid outline, check whether the outline alone describes the whole symbol. If `inspect` lists `currentColor@0.2` and `currentColor`, try removing the 20% paint to keep the outline.

```sh
node scripts/singlepath.ts convert fixtures/duotone.svg --strategy cutout --color 'currentColor@0.2' -o outline.svg --preview outline.png
```

Check the result for missing edges. A faint stroke can complete a contour that the darker stroke only partly traces. Compare Union in that case. Cutout removes visible regions even when another paint lies underneath. If both regions need to remain distinguishable, try Gap where they touch.

## Compare drafts in the browser

Try **Import SVG → clipped** to see how a stripe follows the edge of a circular clip. Singlepath resolves local `<use>` references and clipping paths before fitting the icon. Masks, filters, complex CSS and gradients with transparent stops need review. See the [conversion checks](specification.md#conversion-and-visual-checks) for details.

- **Cutout paint** lets you toggle several swatches together. With two paints, select either swatch to switch which one becomes transparent.
- **Gap mode** shows the preferred placement while **Auto-select strategy** is on. Older shared links without a gap mode use **Centered**. Compare both on **layers** and watch the lower edges of the top two shapes.
- **Precision** starts on **Auto**. It tries three decimal places and increases to five if needed. Choose a number to set a fixed precision.

Open **Output → Areas** to check which fills remain separate after conversion. If Union joins two shapes you want to color independently, try Gap and check the result at the intended size. [Splitting areas](specification.md#splitting-and-ordering-areas) cannot recover a boundary that Union removed.

## Review an automatic cutout

The browser's **Cutout paint → Auto-select paints** button and the CLI's `candidates` command use the same suggestion. Inspect the Cutout entry's `color` in `report.json`. It holds one paint or an array. The `colors` field lists the source palette.

- **Trace the visible outline.** Account for clipping, strokes and overpainting. A final stroke can belong to the frame. Enclosed transparent holes are separate from the outside background. A color used both inside and on the rim needs special care because choosing it affects every visible occurrence.
- **Check related shades.** When one paint owns most of the outline, an edge region touching that paint can match an enclosed detail. The converter compares perceptual color distances in Oklab and checks contrast against the dominant paint. This also works for dark marks on a light background. A detached accent or an unresolved `currentColor` needs visual judgment.
- **Check the entire gradient.** Each opaque linear or radial gradient counts as one paint. A close match at just one stop can hide a large change across the gradient. Inspect the full range before including it. Preserve the exact local reference from `inspect`.
- **Check the resulting opening.** An edge cut can turn a closed hole into a notch. When all paints reach the outside, the proposed cut may remove a whole component. Compare Gap if both shapes need to survive. If only one occurrence of a shared paint should be removed, check Mixed when available. A selective vector edit may still be needed within a connected region.

The [specification](specification.md#monochrome-strategies) describes the sampling and thresholds. They guide the suggestion. The actual cut uses vector regions. Very thin borders can disappear in the sampled view, so inspect the enlarged outline as well as the small icon.

### WeRead example

The blue background and the last blue stroke form the rounded frame. The speech bubble is `#f3faff`. The pages run from `#e8eff4` to `#edf4fb`. For a filled badge, cut out the bubble and the page gradient together. Check that the two dots remain solid, the book's center fold stays visible and the bottom rim survives. If another export lacks the rim, removing the pages opens the bottom edge. Show that difference before recommending it.

For the source with the paint IDs below, reproduce the selection with this command. Read the actual IDs from each export.

```sh
node scripts/singlepath.ts convert weread.source.svg --strategy cutout --color '#f3faff' --color 'url(#paint0_linear_5238_69513)' -o badge.svg --preview badge.png
```

## Carry the selection through to export

- For an automatic Mixed draft, use `--strategy mixed --gap 0.5` or substitute the shared width from your draft. See [Ladybug](cli.md#combine-treatments-in-one-region) and [Launch](cli.md#combine-treatments-across-regions). To preserve manual changes, export **Custom** in the editor or replay your [edited CLI plan](cli.md#edit-a-conversion-plan) with `--plan`. Keep the same source and profile.
- For Union use `--strategy union` or `--monochrome`.
- For Cutout repeat `--color` once per chosen paint. Pass the whole set in one call so later overpainting and transparent holes survive. Leave at least one visible paint. In the browser, **Invert** swaps removed and retained paints. Check for a saved selection when reopening a shared link.
- For Gap specify both the width and the placement, for example `--strategy gap --gap 0.5 --gap-mode layered`. The CLI defaults to centered for `--strategy gap`. Automatic selection compares both placements. Width is in output units. Reduce it if a stroke or island disappears and check the result at the target size again.
