import type {Attributes, SvgNode, RawGradient} from './types.ts';

// Strip only the standard, inert SVG 1.1 declaration used by older exporters.
// Never parse an internal subset or fetch a DTD.
export function cleanHeader(xml: string) {
	if (!xml.includes('<!DOCTYPE')) {
		return xml;
	}

	return xml.replace(
		/^(\s*(?:<\?xml\s[^?]*\?>\s*)?(?:<!--(?:[^-]|-(?!-))*-->\s*)*)<!DOCTYPE\s+svg\s+PUBLIC\s+(["'])-\/\/W3C\/\/DTD SVG 1\.1\/\/EN\2\s+(["'])https?:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd\3\s*>/u,
		'$1',
	);
}

const localId = /^#([^\s"#'()]+)$/u;
export const localUrl = /^url\(\s*(["']?)#([^\s"#'()]+)\1\s*\)$/iu;
const presentation = new Set(
	'fill stroke fill-rule clip-rule clip-path stroke-width stroke-linecap stroke-linejoin stroke-miterlimit opacity stroke-opacity fill-opacity display visibility stop-color stop-opacity'.split(
		' ',
	),
);

// Expand local references before walking the painted tree. Rebuild only
// reachable definitions so unused gradients, symbols and editor data stay inert.
export function resolveDefinitions(
	root: SvgNode,
	refuse: (message: string) => never,
) {
	const ids = new Map<string, SvgNode>();
	const clips = new Map<string, SvgNode>();
	const active = new Set<string>();
	const rules: Array<[string, Attributes]> = [];
	let remaining = 20_000;
	let budget = 4_000_000;
	function declarations(text: string) {
		const result = Object.create(null) as Attributes;
		for (const item of text.split(';')) {
			if (!item.trim()) {
				continue;
			}

			const i = item.indexOf(':');
			const key = item.slice(0, i).trim().toLowerCase();
			const value = item.slice(i + 1).trim();
			if (
				(key === 'overflow' && value === 'visible')
				|| key === 'enable-background'
				|| (key === 'isolation' && value === 'isolate')
			) {
				continue;
			}

			if (i < 1 || !presentation.has(key) || !value || value.includes('!')) {
				refuse('Expand unsupported CSS declaration ' + item.trim() + '.');
			}

			result[key] = value;
		}

		return result;
	}

	function index(node: SvgNode) {
		if (node.name === 'metadata') {
			return;
		}

		const {id} = node.attrs;
		if (id) {
			if (ids.has(id)) {
				refuse('Duplicate SVG id #' + id + '.');
			}

			ids.set(id, node);
		}

		if (node.name === 'style') {
			const css = node.text.replaceAll(/\/\*[\s\S]*?\*\//gu, '').trim();
			const rest = css.replaceAll(
				/([^{}]+)\{([^{}]*)\}/guy,
				(_, selectors: string, body: string) => {
					const style = declarations(body);
					if (rules.length > 20_000) {
						refuse('Simplify the stylesheet.');
					}

					for (const selector of selectors.split(',')) {
						const match = /^\.([\w-]+)$/u.exec(selector.trim());
						if (!match) {
							refuse('Expand complex CSS selectors before conversion.');
						}

						rules.push([match[1], style]);
					}

					return '';
				},
			);
			if (rest.trim()) {
				refuse('Expand external or nested styles before conversion.');
			}
		}

		for (const child of node.children) {
			index(child);
		}
	}

	index(root);
	function resolve(id: string, isClip: boolean) {
		const target = ids.get(id);
		if (!target) {
			refuse('Missing local SVG reference #' + id + '.');
		}

		if (active.has(id) || active.size >= 32) {
			refuse('Circular or deeply nested SVG reference #' + id + '.');
		}

		if (isClip && target.name !== 'clipPath') {
			refuse('Expected a clipPath for #' + id + '.');
		}

		if (
			!isClip
			&& ![
				'g',
				'use',
				'path',
				'circle',
				'ellipse',
				'rect',
				'polygon',
				'polyline',
				'line',
			].includes(target.name)
		) {
			refuse('Expand the referenced <' + target.name + '> before conversion.');
		}

		active.add(id);
		const result = expand(target, isClip);
		active.delete(id);
		return result;
	}

	function attributes(node: SvgNode) {
		if (--remaining < 0) {
			refuse('Too many expanded SVG elements.');
		}

		const attrs = Object.assign(Object.create(null) as Attributes, node.attrs);
		for (const value of Object.values(attrs)) {
			budget -= value.length;
		}

		if (budget < 0) {
			refuse('Expanded SVG exceeds the size limit.');
		}

		if (attrs.class) {
			budget -= rules.length;
			if (budget < 0) {
				refuse('Simplify the stylesheet.');
			}

			const names = new Set(attrs.class.split(/\s+/u));
			for (const [key, rule] of rules) {
				if (names.has(key)) {
					Object.assign(attrs, rule);
				}
			}
		}

		if (attrs.style) {
			Object.assign(attrs, declarations(attrs.style));
		}

		for (const key of [
			'style',
			'class',
			'id',
			'xml:space',
			'enable-background',
			'aria-labelledby',
			'aria-describedby',
			'tabindex',
		]) {
			delete attrs[key];
		}

		for (const key of Object.keys(attrs)) {
			if (/^(?:inkscape:|sodipodi:|sketch:|serif:|aria-)/u.test(key)) {
				delete attrs[key];
			}
		}

		return attrs;
	}

	function expand(node: SvgNode, isDefinition = false): SvgNode | undefined {
		let {name, text} = node;
		if (
			[
				'metadata',
				'style',
				'defs',
				'symbol',
				'sodipodi:namedview',
				'linearGradient',
				'radialGradient',
			].includes(name)
			|| (name === 'clipPath' && !isDefinition)
		) {
			return undefined;
		}

		const attrs = attributes(node);
		if (name === 'svg') {
			for (const key of ['version', 'baseProfile', 'x', 'y', 'xmlns:xlink']) {
				delete attrs[key];
			}

			for (const key of Object.keys(attrs)) {
				if (key.startsWith('xmlns:')) {
					delete attrs[key];
				}
			}

			if (
				!attrs.preserveAspectRatio
				|| /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?: meet)?)$/u.test(
					attrs.preserveAspectRatio,
				)
			) {
				delete attrs.preserveAspectRatio;
			}
		}

		if (attrs.overflow === 'visible') {
			delete attrs.overflow;
		}

		if (attrs.display === 'none' || attrs.opacity === '0') {
			return undefined;
		}

		const isLeaf =
			node.children.length === 0
			&& !['use', 'g', 'svg', 'clipPath'].includes(name);
		if (attrs.visibility === 'hidden' && isLeaf) {
			return undefined;
		}

		if (isLeaf && attrs['fill-opacity'] === '0') {
			attrs.fill = 'none';
			delete attrs['fill-opacity'];
		}

		if (isLeaf && attrs['stroke-opacity'] === '0') {
			attrs.stroke = 'none';
			delete attrs['stroke-opacity'];
		}

		for (const key of ['filter', 'mask', 'stroke-dasharray']) {
			if (attrs[key] === 'none') {
				delete attrs[key];
			}
		}

		for (const key of ['opacity', 'stroke-opacity', 'fill-opacity']) {
			if (attrs[key] !== undefined && Number(attrs[key]) === 1) {
				delete attrs[key];
			}
		}

		if (attrs.visibility === 'visible') {
			delete attrs.visibility;
		}

		if (attrs.display === 'inline') {
			delete attrs.display;
		}

		let children;
		if (name === 'use') {
			const id = localId.exec(
				(attrs.href ?? attrs['xlink:href'] ?? '').trim(),
			)?.[1];
			if (!id) {
				refuse('Use a local #id reference in <use>.');
			}

			if (node.children.some(c => !['title', 'desc'].includes(c.name))) {
				refuse('Expand nested content in <use>.');
			}

			const x = attrs.x ?? '0';
			const y = attrs.y ?? '0';
			if (
				[x, y].some(
					v =>
						!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?(?:px)?$/u.test(
							v.trim(),
						),
				)
			) {
				refuse('Use numeric x and y on <use>.');
			}

			for (const key of ['x', 'y', 'width', 'height', 'href', 'xlink:href']) {
				delete attrs[key];
			}

			const target = resolve(id, false);
			if (!target) {
				return undefined;
			}

			name = 'g';
			children = [target];
			const dx = Number(x.trim().replace(/px$/u, ''));
			const dy = Number(y.trim().replace(/px$/u, ''));
			if (dx || dy) {
				const translate = 'translate(' + dx + ' ' + dy + ')';
				attrs.transform = [attrs.transform, translate]
					.filter(Boolean)
					.join(' ');
			}
		} else {
			children = node.children
				.map(c => expand(c))
				.filter(c => c !== undefined);
		}

		const clip = attrs['clip-path']?.trim();
		if (clip === 'none') {
			delete attrs['clip-path'];
		} else if (clip !== undefined) {
			const id = localUrl.exec(clip)?.[2];
			if (!id) {
				refuse('Use a local url(#id) for clip-path.');
			}

			if (!clips.has(id)) {
				const target = resolve(id, true);
				if (!target) {
					refuse('Empty clipping path #' + id + '.');
				}

				clips.set(id, target);
			}

			attrs['clip-path'] = 'url(#' + id + ')';
		}

		return {
			name,
			attrs,
			children,
			text,
		};
	}

	const tree = expand(root);
	if (!tree) {
		refuse('The SVG is hidden.');
	}

	// Follow only local paint servers reached by a painted shape. Inkscape
	// often keeps the stops in a separate gradient referenced by href.
	function gradient(id: string, chain: string[] = []): RawGradient {
		if (chain.includes(id) || chain.length >= 32) {
			refuse('Circular or deeply nested gradient #' + id + '.');
		}

		const node = ids.get(id);
		if (!node) {
			refuse('Missing local gradient #' + id + '.');
		}

		const {name, children} = node;
		if (!['linearGradient', 'radialGradient'].includes(name)) {
			refuse('Expected a linear or radial gradient for #' + id + '.');
		}

		const attrs = attributes(node);
		const href = attrs.href ?? attrs['xlink:href'];
		delete attrs.href;
		delete attrs['xlink:href'];
		let base;
		if (href !== undefined) {
			const parent = localId.exec(href.trim())?.[1];
			if (!parent) {
				refuse('Use a local #id for the gradient reference.');
			}

			base = gradient(parent, [...chain, id]);
		}

		const stops = [];
		for (const child of children) {
			if (['title', 'desc'].includes(child.name)) {
				continue;
			}

			if (child.name !== 'stop' || child.children.length > 0) {
				refuse('Expand unsupported content in gradient #' + id + '.');
			}

			stops.push(attributes(child));
		}

		if (stops.length === 0 && !base) {
			refuse('Gradient #' + id + ' has no color stops.');
		}

		const inherited = {...base?.attrs};
		if (base && base.name !== name) {
			for (const key of Object.keys(inherited)) {
				if (
					!['gradientUnits', 'gradientTransform', 'spreadMethod'].includes(key)
				) {
					delete inherited[key];
				}
			}
		}

		if (stops.length === 0 && base) {
			// Bound repeated expansion of a large inherited ramp.
			remaining -= base.stops.length;
			if (remaining < 0) {
				refuse('Too many expanded gradient stops.');
			}
		}

		return {
			name,
			attrs: {...inherited, ...attrs},
			stops: stops.length > 0 ? stops : (base?.stops ?? []),
		};
	}

	return {tree, clips, gradient};
}
