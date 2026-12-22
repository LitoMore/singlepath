# Singlepath README cover

## Current SVG cover

The [cover](cover.svg) is a hand-composed SVG. Its design brief is recorded below for future revisions. No image generator was used for this version.

> Draw Singlepath as one continuous cobalt S with a hollow square anchor at each end. Pair it with a bold navy wordmark. Give the mark and wordmark the most space. On the right, place the blue rocket and its navy single-path result on one dotted canvas. Connect them with shared alignment guides and a muted arrow. Frame the result with a cobalt selection box. Keep the shapes legible at mobile widths.

- The [project mark](../web/public/mark.svg) uses one path on a 24 × 24 canvas. The two holes are subpaths. The same path data appears in the cover.
- The wordmark uses Inter at weight 725, converted to outlines so the cover renders without external fonts.
- Launch is an original Singlepath example drawn on a 48 × 48 grid. Its four shapes form a cobalt body, a cyan window and two curved flames in orange and gold.
- The README cover uses the editor’s default [Launch example](../fixtures/launch.svg). The navy path comes from the command below. Mixed opens the window with Cutout and separates the flames with Layered Gap. The artwork uses a gap of 0.8 units for legibility in thumbnails. The editor and CLI default to 0.5.

```sh
node scripts/singlepath.ts convert fixtures/launch.svg --strategy mixed --gap 0.8
```

## Open Graph image

[SVG source](og.svg) · [PNG for sharing](../web/public/og.png)

> Arrange the README wordmark above the conversion example on a 1200 × 630 canvas. Center the colored layers, arrow and actual monochrome path below the wordmark. Fade in the dot grid toward the bottom and leave room around the artwork for preview crops.

Both sharing images use [Layers](../fixtures/layers.svg) with a layered gap of 0.85 units. Reproduce the navy path and export the Open Graph image from the repository root.

```sh
node scripts/singlepath.ts convert fixtures/layers.svg --strategy gap --gap-mode layered --gap 0.85
rsvg-convert assets/og.svg -o web/public/og.png
```

## GitHub repository social preview

[SVG source](social-preview.svg) · [PNG for GitHub](social-preview.png)

> Center the cobalt mark and navy wordmark on a 1280 × 640 canvas. Set “Turn SVG icons into a single path” underneath, with “single path” in cobalt. Place the three colored layers and the actual layered Gap output on either side of a short arrow. Keep the construction lines clear of the caption and the artwork legible at thumbnail size.

The caption uses Inter at weight 510, converted to outlines. Export from the repository root with librsvg.

```sh
rsvg-convert assets/social-preview.svg -o assets/social-preview.png
```

## Archived glass cover

[Cover](cover.webp) · [Reference sheet](cover-reference.png)

### Generation

Use the built-in `image_gen` tool with the reference sheet attached as the only image and `transparent_background` set to `false`. The generated illustration was 2172 × 724 px (3:1). Keep the full frame, including the shadow beneath the plates. The requested aspect ratio below is the original prompt, not the final dimensions.

### Reference sheet

The 1200 × 440 px sheet places three project assets on a `#fafafa` background, from left to right.

1. The original three-ribbon Singlepath mark shown on the left of the reference sheet.
2. The original [three-layer icon](../fixtures/layers.svg).
3. The same icon converted with the default profile and a layered gap of 0.85 units, displayed in `#172033`.

To reproduce the third reference, run this command from the repository root.

```sh
node scripts/singlepath.ts convert fixtures/layers.svg --strategy gap --gap-mode layered --gap 0.85
```

### Original prompt

```text
Create a finished, ultra-wide GitHub README cover for Singlepath, an open-source SVG converter. Aim for a panoramic 3.6:1 horizontal banner. The attached sheet supplies three precise visual references. Use the blue S mark at left as the logo, the colorful stack in the middle as the input, and the navy stack at right as the output. Recompose these into a polished editorial product illustration.

Layout: One calm horizontal composition on a luminous, near-white ice-gray studio backdrop. Center all important content on the same horizontal axis. Leave generous blank space above and below so the canvas can be cropped to a 3.6:1 strip. Allow 6% breathing room at both ends. On the left, create a confident logo lockup with the small cobalt S mark followed by the exact word “Singlepath” in very bold, tightly kerned, dark midnight navy, modern Swiss sans-serif type like Inter Display Bold. Match the flat logo height to the cap height. The wordmark should be large, beautifully typeset, and unmistakably readable even at a small size. Give this lockup about 43% of the width. Preserve the exact geometry of the reference logo with its three separate sharp diagonal ribbons.

In the right half, show one striking visual demonstration of the conversion. First a tactile, dimensional rendering of the colorful layer icon: exactly three thin, slightly softened, polished translucent acrylic diamond-shaped plates, cyan above cobalt blue above violet. Stack them in parallel with a little air between them, like three pieces of optical glass in isometric view. Make the edges gleam, with realistic refraction, vivid pigment, subtle caustics and soft colored shadows on the surface below. Then one short, fine right-pointing arrow and the matching perfectly flat, solid dark navy single-path glyph from the reference. The glyph is three stacked diamond layers separated by two crisp white chevron-shaped gaps, with no outlines, bevels or shadows. Both icons should be about the same optical width, each roughly 15% of the canvas. Let the contrast between the dimensional glass object and the precise flat vector artwork tell the story.

Behind the flat output only, add very subtle, fine pale blue vector construction lines extending a little beyond its edges, with a few tiny cobalt square anchor points at the corner extrema. Keep the left side clean. Careful optical alignment, refined industrial design, fresh and restrained. The only text is “Singlepath” with that exact capitalization. No other lettering, no labels, no code, no borders, no cards, no watermark.
```

### Export

Save the generated image as `cover.png` and encode it for the README without resizing or cropping.

```sh
cwebp -q 95 -m 6 -sharp_yuv cover.png -o assets/cover.webp
```
