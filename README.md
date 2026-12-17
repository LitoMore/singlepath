![Singlepath](assets/cover.svg)

Convert an SVG icon into one monochrome `<path>`. Compare the result with the original at icon size to catch missing details before you export.

## Try it in the browser

[Open Singlepath](https://litomore.github.io/singlepath/), then drop in an SVG, paste markup or import a URL. Files stay in your browser. URL imports contact the source host, and shared links include the source URL and your settings.

Try **Import SVG → layers.svg**. Switch between three ways to handle color boundaries.

| Option | What happens to the stacked shapes |
| --- | --- |
| **Union** | All three shapes merge into a solid silhouette. |
| **Cutout** | Selected colors become transparent. |
| **Gap** | A narrow opening separates the layers. |

Check the edges at 16 px. Copy the SVG or path data to your clipboard, or download the file. See [Choosing a monochrome treatment](references/monochrome.md) for help with gradients, cutouts and gap placement.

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

## Adopt Singlepath in an icon library

The default profile fits a 24 × 24 canvas. Use [a built-in profile](references/cli.md#choose-a-profile) or define your own using the [Singlepath specification](references/specification.md).

## Contributing

See the [contributing guide](CONTRIBUTING.md) to set up the project and test your changes.

## License

MIT
