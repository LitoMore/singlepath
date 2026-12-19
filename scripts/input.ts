import {SaxesParser} from 'saxes';
import svgpath from 'svgpath';
import {svgPathBbox} from 'svg-path-bbox';
import type {
	Attributes,
	SvgNode,
	RawGradient,
	Gradient,
	ClipPart,
	Part,
	OpacityGroup,
	Source,
} from './types.ts';
import {cleanHeader, resolveDefinitions, localUrl} from './definitions.ts';

export const ns = 'http://www.w3.org/2000/svg';
export class Review extends Error {}

function refuse(message: string): never {
	throw new Review(message);
}

export function parse(xml: string) {
	if (new TextEncoder().encode(xml).byteLength > 2_000_000) {
		refuse('Split large artwork into individual icons first.');
	}

	let root: SvgNode | undefined;
	const stack: SvgNode[] = [];
	const parser = new SaxesParser({xmlns: false});
	parser.on('doctype', () =>
		refuse('Remove the document type and external entities.'),
	);
	parser.on('processinginstruction', () =>
		refuse('Remove XML processing instructions.'),
	);
	parser.on('opentag', ({name, attributes}) => {
		if (stack.length > 64) {
			refuse('Flatten deeply nested groups.');
		}

		const node = {
			name,
			attrs: attributes,
			children: [],
			text: '',
		};
		const parent = stack.at(-1);
		if (parent) {
			parent.children.push(node);
		} else {
			root = node;
		}

		stack.push(node);
	});
	parser.on('closetag', () => {
		stack.pop();
	});
	function addText(value: string) {
		const parent = stack.at(-1);
		if (parent) {
			parent.text += value;
		}
	}

	parser.on('text', addText);
	parser.on('cdata', addText);
	parser.write(cleanHeader(xml)).close();
	if (root?.name !== 'svg') {
		throw new Error('Expected an SVG root.');
	}

	return root;
}

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/iu;
function number(raw: string | number) {
	if (!numeric.test(String(raw).trim()) || !Number.isFinite(Number(raw))) {
		refuse('Expected a finite user-unit number, got ' + raw);
	}

	return Number(raw);
}

function list(raw: string) {
	return (raw ?? '')
		.trim()
		.replaceAll(/\s+/gu, ' ')
		.split(/ ?, ?| /u)
		.map(value => number(value));
}

function positive(value: number) {
	if (!(value > 0)) {
		refuse('Expected a positive shape dimension.');
	}

	return value;
}

const fields: Record<string, string> = {
	svg: 'viewBox xmlns width height role aria-label aria-hidden focusable xmlns:xlink',
	g: '',
	clipPath: 'clipPathUnits',
	path: 'd',
	rect: 'x y width height rx ry',
	circle: 'cx cy r',
	ellipse: 'cx cy rx ry',
	line: 'x1 y1 x2 y2',
	polygon: 'points',
	polyline: 'points',
};
const paintProps = new Set(
	'fill stroke fill-opacity stroke-opacity fill-rule clip-rule stroke-width stroke-linejoin stroke-linecap stroke-miterlimit'.split(
		' ',
	),
);
function checkTransform(value: string) {
	const args: Record<string, number[]> = {
		translate: [1, 2],
		scale: [1, 2],
		rotate: [1, 3],
		matrix: [6],
		skewX: [1],
		skewY: [1],
	};
	let rest = value.trim();
	while (rest) {
		const m = /^(\w+)\s*\(([^()]*)\)\s*,?\s*/u.exec(rest);
		if (
			!m
			|| !Object.hasOwn(args, m[1])
			|| !args[m[1]].includes(list(m[2]).length)
		) {
			refuse('Expand invalid or unsupported transform ' + value);
		}

		rest = rest.slice(m[0].length);
	}
}

export function validPath(d: string): ReturnType<typeof svgpath> {
	if (!d?.trim()) {
		throw new Error('Empty path data.');
	}

	// Svgpath exposes parser diagnostics and segments at runtime.
	const p = svgpath(d) as ReturnType<typeof svgpath> & {
		err: string;
		segments: Array<[string, ...number[]]>;
	};
	if (
		p.err
		|| p.segments.length === 0
		|| p.segments.some(([, ...args]) => args.some(n => !Number.isFinite(n)))
	) {
		throw new Error(p.err || 'Invalid path data.');
	}

	return p;
}

function shape(name: string, a: Attributes) {
	const x = number(a.x ?? 0);
	const y = number(a.y ?? 0);
	if (name === 'path') {
		return validPath(a.d).toString();
	}

	if (name === 'line') {
		return (
			'M'
			+ [a.x1 ?? 0, a.y1 ?? 0, a.x2 ?? 0, a.y2 ?? 0]
				.map(value => number(value))
				.join(' ')
		);
	}

	if (name === 'polygon' || name === 'polyline') {
		const points = list(a.points);
		if (points.length < 4 || points.length % 2) {
			throw new Error('Invalid points.');
		}

		return 'M' + points.join(' ') + (name === 'polygon' ? 'Z' : '');
	}

	if (name === 'rect') {
		const w = positive(number(a.width));
		const h = positive(number(a.height));
		const u = Math.min(w / 2, number(a.rx ?? a.ry ?? 0));
		const v = Math.min(h / 2, number(a.ry ?? a.rx ?? 0));
		if (u < 0 || v < 0) {
			refuse('Negative corner radius.');
		}

		if (!u || !v) {
			return `M${x} ${y}h${w}v${h}h${-w}Z`;
		}

		const arc = 'a' + u + ' ' + v + ' 0 0 1 ';
		return `M${x + u} ${y}H${x + w - u}${arc}${u} ${v}V${y + h - v}${arc}${-u} ${v}H${x + u}${arc}${-u} ${-v}V${y + v}${arc}${u} ${-v}Z`;
	}

	const cx = number(a.cx ?? 0);
	const cy = number(a.cy ?? 0);
	const rx = positive(number(a.r ?? a.rx));
	const ry = positive(number(a.r ?? a.ry));
	return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
}

// Closing a single straight segment encloses no fill. A path can contain
// several such strokes, even when it inherits the default black fill.
function onlyLineSegments(d: string) {
	let hasSegment = false;
	let hasOnlyLines = true;
	validPath(d).iterate(([command]) => {
		const kind = command.toUpperCase();
		if (kind === 'M' || kind === 'Z') {
			hasSegment = false;
		} else {
			if (hasSegment || !['L', 'H', 'V'].includes(kind)) {
				hasOnlyLines = false;
			}

			hasSegment = true;
		}
	});
	return hasOnlyLines;
}

function parseOpacity(raw = '1') {
	const value = raw.trim();
	const alpha = value.endsWith('%')
		? number(value.slice(0, -1)) / 100
		: number(value);
	return Math.min(1, Math.max(0, alpha));
}

// Keep the base paint separate from alpha. A group composites its children
// together, while fill-opacity and stroke-opacity apply to individual paints.
function splitAlpha(value: string) {
	const color = value.trim().toLowerCase();
	if (color === 'transparent') {
		return {base: 'none', alpha: 0};
	}

	if (/^#(?:[\da-f]{4}|[\da-f]{8})$/u.test(color)) {
		const digits = color.length === 5 ? 1 : 2;
		const alpha = Number.parseInt(color.slice(-digits), 16) / (digits === 1 ? 15 : 255);
		return {base: color.slice(0, -digits), alpha};
	}

	const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,([^(),]+)\)$/u.exec(color)
		?? /^rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\/([^(),]+)\)$/u.exec(color);
	return rgba
		? {base: 'rgb(' + rgba.slice(1, 4).join(',') + ')', alpha: parseOpacity(rgba[4])}
		: {base: value, alpha: 1};
}

export function paint(value: string) {
	const color = value.trim().toLowerCase();
	if (color === 'black') {
		return '#000000';
	}

	if (color === 'white') {
		return '#ffffff';
	}

	if (color === 'red') {
		return '#ff0000';
	}

	if (color === 'blue') {
		return '#0000ff';
	}

	if (color === 'green') {
		return '#008000';
	}

	const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/u.exec(color)
		?? /^rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)\s*\)$/u.exec(color);
	if (rgb?.slice(1).every(n => Number(n) <= 255) === true) {
		return (
			'#'
			+ rgb
				.slice(1)
				.map(n => Number(n).toString(16).padStart(2, '0'))
				.join('')
		);
	}

	if (/^#[\da-f]{3}$/u.test(color)) {
		return '#' + [...color.slice(1)].map(c => c + c).join('');
	}

	// The renderer expects the SVG spelling, including when used as a stroke paint.
	if (color === 'currentcolor') {
		return 'currentColor';
	}

	if (/^#[\da-f]{6}$/u.test(color) || color === 'none') {
		return color;
	}

	refuse('Resolve paint ' + value + ' to opaque hex or none.');
}

export function transform(d: string, chain: string[]) {
	const path = validPath(d);
	for (const value of chain) {
		path.transform(value);
	}

	return path.toString();
}

// The bounding box for objectBoundingBox is local to the referencing
// element, before its transform, stroke expansion or clipping.
function objectBox(parts: ClipPart[], chain: string[]) {
	let left = Infinity;
	let top = Infinity;
	let right = -Infinity;
	let bottom = -Infinity;
	for (const part of parts) {
		const local = part.chain.slice(0, part.chain.length - chain.length);
		const [x, y, r, b] = svgPathBbox(transform(part.d, local));
		left = Math.min(left, x);
		top = Math.min(top, y);
		right = Math.max(right, r);
		bottom = Math.max(bottom, b);
	}

	if (!(right > left && bottom > top)) {
		return null;
	}

	return (
		'matrix(' + [right - left, 0, 0, bottom - top, left, top].join(' ') + ')'
	);
}

function extentFor(key: string, box: number[]) {
	if (key === 'r') {
		return Math.hypot(box[2], box[3]) / Math.SQRT2;
	}

	return key === 'width' || key.includes('x') ? box[2] : box[3];
}

// Alpha is the geometry contract. Fully opaque stops cover the painted
// shape regardless of their colors. Preserve the ramp for the source preview.
function gradientPaint(
	{name, attrs, stops}: RawGradient,
	viewBox: number[],
	id: string,
): Gradient {
	const isRadial = name === 'radialGradient';
	const coords = isRadial
		? ['cx', 'cy', 'r', 'fx', 'fy']
		: ['x1', 'x2', 'y1', 'y2'];
	const isUserSpace = attrs.gradientUnits === 'userSpaceOnUse';
	if (isUserSpace && !isRadial) {
		attrs.x2 ??= '100%';
	}

	if (isUserSpace && isRadial) {
		attrs.cx ??= '50%';
		attrs.cy ??= '50%';
		attrs.r ??= '50%';
	}

	const normalized: Gradient['attrs'] = {...attrs};
	for (const [key, value] of Object.entries(attrs)) {
		if (
			(key === 'gradientUnits'
				&& ['userSpaceOnUse', 'objectBoundingBox'].includes(value))
			|| (key === 'spreadMethod' && ['pad', 'reflect', 'repeat'].includes(value))
		) {
			continue;
		}

		if (key === 'gradientTransform') {
			checkTransform(value);
			continue;
		}

		if (!coords.includes(key)) {
			refuse('Resolve ' + key + ' on gradient #' + id + '.');
		}

		const isPercent = value.endsWith('%');
		let n = number(isPercent ? value.slice(0, -1) : value.replace(/px$/u, ''));
		if (isPercent) {
			const extent = isUserSpace ? extentFor(key, viewBox) : 1;
			n = (n * extent) / 100;
		}

		if (key === 'r' && n < 0) {
			refuse('Invalid gradient radius.');
		}

		normalized[key] = n;
	}

	let previous = 0;
	const ramp = stops.map(stop => {
		for (const key of Object.keys(stop)) {
			if (!['offset', 'stop-color', 'stop-opacity'].includes(key)) {
				refuse('Resolve ' + key + ' on a stop in #' + id + '.');
			}
		}

		const {base, alpha} = splitAlpha(stop['stop-color'] ?? '#000');
		if (alpha < 1 || parseOpacity(stop['stop-opacity']) < 1) {
			refuse(
				'Gradient #'
				+ id
				+ ' has transparency. Choose an opaque outline before conversion.',
			);
		}

		const color = paint(base);
		if (color === 'none') {
			refuse('Choose an opaque stop color in #' + id + '.');
		}

		const value = stop.offset ?? '0';
		const offset = value.endsWith('%')
			? number(value.slice(0, -1)) / 100
			: number(value);
		previous = Math.min(1, Math.max(previous, offset));
		return {offset: previous, color};
	});
	return {name, attrs: normalized, stops: ramp};
}

export function inspect(xml: string): Source {
	const {tree: root, clips, gradient} = resolveDefinitions(parse(xml), refuse);
	const gradients: Source['gradients'] = {};
	function resolvePaint(value: string) {
		if (!/^url\(/iu.test(value)) {
			return paint(value);
		}

		const id = localUrl.exec(value)?.[2];
		if (!id) {
			refuse('Use a local url(#id) for a gradient.');
		}

		const key = 'url(#' + id + ')';
		gradients[key] ??= gradientPaint(gradient(id), viewBox, id);
		return key;
	}

	const translucent: Source['translucent'] = {};
	function layer(value: string, channel: string | undefined, groupAlpha: number) {
		const {base, alpha} = splitAlpha(value);
		const amount = alpha * parseOpacity(channel);
		const basePaint = amount === 0 ? 'none' : resolvePaint(base);
		if (basePaint === 'none' || (amount === 1 && groupAlpha === 1)) {
			return {key: basePaint, amount};
		}

		const effective = Number((amount * groupAlpha).toPrecision(12));
		const key = basePaint + '@' + effective;
		translucent[key] = {paint: basePaint, opacity: effective};
		return {key, amount};
	}

	const colors = new Set<string>();
	const elements: Source['elements'] = {};
	const initial = {
		fill: '#000',
		stroke: 'none',
		'fill-rule': 'nonzero',
		'clip-rule': 'nonzero',
	};
	let title = '';
	let remaining = 30_000;
	function visit(
		node: SvgNode,
		inherited: Attributes,
		transforms: string[],
		context: {isClipping: boolean; isRelative: boolean; groups?: OpacityGroup[]},
	): ClipPart[] {
		const {isClipping, isRelative: hasRelativeUnits} = context;
		if (--remaining < 0) {
			refuse('Too many clip instances. Simplify the artwork.');
		}

		const {name, attrs: a, children, text} = node;
		if (['title', 'desc'].includes(name) && children.length === 0) {
			if (!isClipping && name === 'title' && !title) {
				title = text.trim();
			}

			return [];
		}

		if (!Object.hasOwn(fields, name) || (name === 'svg' && node !== root)) {
			refuse('Expand or remove <' + name + '> before conversion.');
		}

		if (text.trim()) {
			refuse('Convert text to outlines.');
		}

		const alpha = isClipping ? 1 : parseOpacity(a.opacity);
		if (!alpha) {
			return [];
		}

		const parents = context.groups ?? [];
		const groups = alpha === 1 ? parents : [...parents, {opacity: alpha}];
		const style = {...inherited};
		for (const [key, value] of Object.entries(a)) {
			if (paintProps.has(key)) {
				style[key] = value.trim();
			} else if (key === 'transform' && name !== 'svg') {
				checkTransform(value);
			} else if (
				!fields[name].split(' ').includes(key)
				&& key !== 'opacity'
				&& key !== 'clip-path'
				&& !key.startsWith('data-')
			) {
				refuse('Resolve ' + key + ' on <' + name + '> before conversion.');
			}
		}

		const chain = a.transform ? [a.transform, ...transforms] : transforms;
		let parts: ClipPart[];
		if (['svg', 'g', 'clipPath'].includes(name)) {
			parts = children.flatMap(child =>
				visit(child, style, chain, {...context, groups}),
			);
		} else {
			if (
				children.some(
					c => !['title', 'desc'].includes(c.name) || c.children.length > 0,
				)
			) {
				refuse('Flatten nested content in <' + name + '>.');
			}

			const attrs = {...a};
			for (const key of fields[name].split(' ')) {
				if (key === 'd' || key === 'points' || !attrs[key]?.length) {
					continue;
				}

				if (attrs[key].endsWith('%')) {
					const extent = hasRelativeUnits ? 1 : extentFor(key, viewBox);
					attrs[key] = String((number(attrs[key].slice(0, -1)) * extent) / 100);
				} else {
					attrs[key] = attrs[key].replace(/px$/u, '');
				}
			}

			const rule = style[isClipping ? 'clip-rule' : 'fill-rule'];
			if (!['nonzero', 'evenodd'].includes(rule)) {
				refuse('Invalid fill or clip rule.');
			}

			const part: ClipPart = {
				d: shape(name, attrs),
				chain,
				rule,
				clips: [],
			};
			if (!isClipping) {
				elements[name] = (elements[name] ?? 0) + 1;
				const width = number((style['stroke-width'] ?? '1').replace(/px$/u, ''));
				if (width < 0) {
					refuse('Invalid stroke width.');
				}

				const groupAlpha = groups.reduce((product, group) => product * group.opacity, 1);
				const stroke = layer(width ? style.stroke : 'none', style['stroke-opacity'], groupAlpha);
				const isLine = name === 'line'
					|| (['path', 'polyline', 'polygon'].includes(name)
						&& style.fill !== 'none' && stroke.key !== 'none' && onlyLineSegments(part.d));
				const fill = layer(isLine ? 'none' : style.fill, style['fill-opacity'], groupAlpha);

				const cap = style['stroke-linecap'] ?? 'butt';
				const join = style['stroke-linejoin'] ?? 'miter';
				const miterLimit = number(style['stroke-miterlimit'] ?? 4);
				if (
					!['round', 'butt', 'square'].includes(cap)
					|| !['round', 'miter', 'bevel'].includes(join)
					|| miterLimit < 1
				) {
					refuse('Unsupported stroke cap, join or miter limit.');
				}

				if (fill.key === 'none' && stroke.key === 'none') {
					return [];
				}

				Object.assign(part, {
					fill: fill.key,
					stroke: stroke.key,
					opacityGroups: groups,
					fillOpacity: fill.amount,
					strokeOpacity: stroke.amount,
					width,
					cap,
					join,
					miterLimit,
				} satisfies Omit<Part, keyof ClipPart>);
			}

			parts = [part];
		}

		if (a['clip-path'] && parts.length > 0) {
			const id = a['clip-path'].slice(5, -1);
			const clip = clips.get(id);
			if (!clip) {
				refuse('Missing clip path #' + id);
			}

			const units = clip.attrs.clipPathUnits ?? 'userSpaceOnUse';
			if (!['userSpaceOnUse', 'objectBoundingBox'].includes(units)) {
				refuse('Unsupported clipPathUnits on #' + id + '.');
			}

			const isRelative = units === 'objectBoundingBox';
			const matrix = isRelative ? objectBox(parts, chain) : null;
			if (isRelative && !matrix) {
				return [];
			}

			const boundary = visit(
				clip,
				initial,
				matrix ? [matrix, ...chain] : chain,
				{isClipping: true, isRelative},
			);
			if (boundary.length === 0) {
				return [];
			}

			for (const part of parts) {
				part.clips.push(boundary);
			}
		}

		return parts;
	}

	if (root.attrs.xmlns && root.attrs.xmlns !== ns) {
		throw new Error('Invalid SVG namespace.');
	}

	let viewBox: number[] = [];
	if (root.attrs.viewBox !== undefined) {
		viewBox = list(root.attrs.viewBox);
	} else if (root.attrs.width && root.attrs.height) {
		viewBox = [
			0,
			0,
			...[root.attrs.width, root.attrs.height].map(v =>
				number(v.replace(/px$/u, '')),
			),
		];
	}

	if (viewBox.length !== 4 || viewBox[2] <= 0 || viewBox[3] <= 0) {
		refuse('Provide a valid viewBox or numeric width and height.');
	}

	const parts = visit(root, initial, [], {isClipping: false, isRelative: false}).filter(
		(part): part is Part => 'fill' in part,
	);
	if (parts.length === 0) {
		refuse('No visible painted geometry. Check the shapes and clipping paths.');
	}

	for (const part of parts) {
		if (part.fill !== 'none') {
			colors.add(part.fill);
		}

		if (part.stroke !== 'none' && part.width) {
			colors.add(part.stroke);
		}
	}

	return {
		parts,
		colors: [...colors],
		title,
		viewBox,
		elements,
		gradients,
		translucent,
	};
}
