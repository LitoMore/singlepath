import {svgPathBbox} from 'svg-path-bbox';
import type {Profile} from './types.ts';
import {readFileSync} from './runtime.ts';
import {Resvg} from './renderer.ts';
import {ns, parse, validPath} from './input.ts';

export function loadProfile(name = 'generic') {
	const path = ['generic', 'compact', 'simple-icons'].includes(name)
		? new URL('../profiles/' + name + '.json', import.meta.url)
		: name;
	const p = JSON.parse(readFileSync(path, 'utf8')) as Profile;
	const {size: canvasSize} = p;
	if (
		!Number.isSafeInteger(canvasSize)
		|| canvasSize < 1
		|| canvasSize > 16_384
		|| !Number.isFinite(p.padding)
		|| p.padding < 0
		|| 2 * p.padding >= canvasSize
		|| !Number.isSafeInteger(p.precision)
		|| !Number.isSafeInteger(p.maxPrecision)
		|| p.precision < 0
		|| p.precision > p.maxPrecision
		|| p.maxPrecision > 8
		|| Number(p.padding.toFixed(3)) !== p.padding
		|| typeof p.requireTitle !== 'boolean'
		|| typeof p.encodeUnicode !== 'boolean'
		|| !['longest', 'either'].includes(p.fit ?? 'longest')
		|| typeof (p.allowExponent ?? false) !== 'boolean'
	) {
		throw new Error('Invalid profile. See profiles/generic.json.');
	}

	return p;
}

export function escape(value: string) {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
}

export function serialize(d: string, title: string, p: Profile) {
	let label = escape(title).replaceAll('&quot;', '"');
	if (p.encodeUnicode) {
		label = label.replaceAll(
			/\P{ASCII}/gu,
			c => '&#' + c.codePointAt(0) + ';',
		);
	}

	const role = label ? ' role="img"' : '';
	return `<svg${role} viewBox="0 0 ${p.size} ${p.size}" xmlns="${ns}">${label ? '<title>' + label + '</title>' : ''}<path d="${d}"/></svg>`;
}

export function bounds(d: string) {
	const [x, y, right, bottom] = svgPathBbox(d);
	const w = right - x;
	const h = bottom - y;
	if (
		[x, y, w, h].some(value => !Number.isFinite(value))
		|| w <= 0
		|| h <= 0
	) {
		throw new Error('Empty or degenerate bounds.');
	}

	return {
		x,
		y,
		w,
		h,
		cx: x + (w / 2),
		cy: y + (h / 2),
	};
}

export function validate(xml: string, p: Profile) {
	const root = parse(xml);
	const path = root.children.at(-1);
	const label = root.children.length === 2 ? root.children.at(0) : null;
	if (
		root.children.length > 2
		|| path?.name !== 'path'
		|| path.children.length > 0
		|| path.text
		|| (label && (label.name !== 'title' || label.children.length > 0))
	) {
		throw new Error(
			'CORE-001: expected an optional title followed by a single path.',
		);
	}

	const title = label?.text.trim() ?? '';
	if (p.requireTitle && !title) {
		throw new Error('TITLE-001: supply a title.');
	}

	const {d} = path.attrs;
	validPath(d);
	if (xml !== serialize(d, title, p) || /[\n\r]/u.test(xml)) {
		throw new Error(
			'SER-001: unexpected markup, attributes, title encoding, whitespace or viewBox.',
		);
	}

	const values = d.match(/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/giu) ?? [];
	if (
		values.some(v => {
			const [base, exponent] = v.toLowerCase().split('e', 2);
			const places =
				(base.split('.', 2)[1]?.length ?? 0) - Number(exponent ?? 0);
			return (
				(exponent !== undefined && p.allowExponent !== true)
				|| places > p.maxPrecision
				|| Object.is(Number(v), -0)
			);
		})
	) {
		throw new Error('NUM-001: precision, exponent or negative zero.');
	}

	const box = bounds(d);
	const target = Number((p.size - (2 * p.padding)).toFixed(3));
	const sides = [box.w, box.h].map(v => Number(v.toFixed(3)));
	const hasCorrectSize =
		p.fit === 'either' ? sides.includes(target) : Math.max(...sides) === target;
	if (
		!hasCorrectSize
		|| [box.cx, box.cy].some(
			v => Math.abs(Number(v.toFixed(3)) - (p.size / 2)) > 0.001000001,
		)
	) {
		throw new Error('GEO-001: incorrect fit or center.');
	}

	const image = new Resvg(xml, {
		fitTo: {mode: 'width', value: 512},
		font: {loadSystemFonts: false},
	}).render();
	if (!image.pixels.some(Boolean)) {
		throw new Error('CORE-002: no visible fill at 512 px.');
	}

	return {
		title,
		box,
		...(Math.max(...sides) > target && {
			warning: 'One dimension exceeds the target. Check for clipping.',
		}),
	};
}
