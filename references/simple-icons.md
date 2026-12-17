# Simple Icons contributions

Use the target checkout's [contribution guide](https://github.com/simple-icons/simple-icons/blob/develop/CONTRIBUTING.md) and [SVGLint configuration](https://github.com/simple-icons/simple-icons/blob/develop/svglint.config.ts) for the final checks. This profile covers the SVG file only.

1. Confirm the official source, the correct standalone mark, brand name and permissions. Keep the source URL and brand color separate from the SVG. Follow the brand guidelines for trademark symbols.
2. Start with an approved monochrome variant. If separation must be introduced, the guide suggests 0.5 units on the 24-unit canvas as a starting point. Have a person decide where gaps belong and inspect them at icon size.
3. Use `--profile simple-icons` and supply the exact data title. The role, title, namespace and 24-unit canvas are serialized in the expected order. Non-ASCII title characters use decimal character references.
4. Compare the candidate with the official artwork. Check for clipping even if one side measures exactly 24. An existing file can pass the repository's size check with slight overshoot on the other side.
5. Check the slug, title, source and primary color against `data/simple-icons.json`. When the file and data entry are in a configured Simple Icons checkout, run `npm run svglint:base -- icons/slug.svg` there, replacing `slug` with the actual filename stem. Run `npm run ourlint` for data changes. The repository also checks details such as redundant path segments and title membership.

Follow the project's AI policy. Do not use AI to generate, replicate or closely imitate proprietary or copyrighted brand artwork. A human contributor must review and approve AI-assisted work before submission and disclose AI use in the pull request.
