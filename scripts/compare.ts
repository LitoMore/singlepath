import type {Source, ClipPart} from './types.ts';
import {Resvg, PNG} from './runtime.ts';
import {ns, transform} from './input.ts';
import {escape} from './profile.ts';

// Render the accepted primitives with independent SVG clipping, not the
// boolean result. Never forward original definitions, URLs or active markup.
export function reference(source: Source, fit: number[], size: number) {
	const ids = new Map<ClipPart[], string>();
	const defs: string[] = [];
	const paints = new Map<string, string>();
	for (const [key, gradient] of Object.entries(source.gradients)) {
		if (!gradient) {
			continue;
		}

		const {name, attrs, stops} = gradient;
		const id = 'gradient' + paints.size;
		paints.set(key, 'url(#' + id + ')');
		const attributes = Object.entries(attrs)
			.map(([k, v]) => ' ' + k + '="' + escape(String(v)) + '"')
			.join('');
		const ramp = stops
			.map(
				({offset, color}) =>
					'<stop offset="' + offset + '" stop-color="' + color + '"/>',
			)
			.join('');
		defs.push(`<${name} id="${id}"${attributes}>${ramp}</${name}>`);
	}

	function clipId(boundary: ClipPart[]): string {
		const known = ids.get(boundary);
		if (known) {
			return known;
		}

		const id = 'clip' + ids.size;
		ids.set(boundary, id);
		const content = boundary
			.map(({d, chain, rule, clips}) => {
				const path = `<path d="${escape(transform(d, chain))}" clip-rule="${rule}"`;
				// SVG allows one clip-path per element. Chain multiple inherited
				// intersections through auxiliary definitions without dropping a clip.
				let child = path + '/>';
				for (const [index, inner] of clips.entries()) {
					let target = clipId(inner);
					if (index) {
						const link = 'link' + defs.length;
						defs.push(
							`<clipPath id="${link}" clip-path="url(#${target})">${child}</clipPath>`,
						);
						target = link;
					}

					child = path + ' clip-path="url(#' + target + ')"/>';
				}

				return child;
			})
			.join('');
		defs.push('<clipPath id="' + id + '">' + content + '</clipPath>');
		return id;
	}

	const content = source.parts
		.map(
			({d, chain, rule, fill, stroke, width, cap, join, miterLimit, clips}) => {
				let shape = `<path d="${escape(d)}" fill="${paints.get(fill) ?? fill}" fill-rule="${rule}" stroke="${paints.get(stroke) ?? stroke}"`
					+ ` stroke-width="${width}" stroke-linecap="${cap}" stroke-linejoin="${join}" stroke-miterlimit="${miterLimit}"/>`;
				for (const value of chain) {
					shape = '<g transform="' + escape(value) + '">' + shape + '</g>';
				}

				for (const clip of clips) {
					shape = '<g clip-path="url(#' + clipId(clip) + ')">' + shape + '</g>';
				}

				return shape;
			},
		)
		.join('');
	const definitions = defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '';
	return `<svg xmlns="${ns}" viewBox="0 0 ${size} ${size}">${definitions}<g transform="matrix(${fit.join(' ')})">${content}</g></svg>`;
}

export function pixels(xml: string, width = 512) {
	return new Resvg(xml, {
		fitTo: {mode: 'width', value: width},
		font: {loadSystemFonts: false},
	}).render().pixels;
}

export function compare(before: string, after: string, width = 512) {
	const a = pixels(before, width);
	const b = pixels(after, width);
	if (a.length !== b.length || a.length !== 4 * width * width) {
		throw new Error('Expected matching square previews.');
	}

	let diff = 0;
	let total = 0;
	const png = new PNG({width: width * 3, height: width});
	for (let i = 0; i < a.length; i += 4) {
		const index =
			((Math.floor(i / (width * 4)) * width * 3) + ((i / 4) % width)) * 4;
		const delta = a[i + 3] - b[i + 3];
		total += Math.max(a[i + 3], b[i + 3]);
		diff += Math.abs(delta);
		for (let c = 0; c < 3; c++) {
			png.data[index + c] = a[i + c] + 255 - a[i + 3];
			png.data[index + (width * 4) + c] = b[i + c] + 255 - b[i + 3];
			png.data[index + (width * 8) + c] =
				255
				- ((delta > 0 && c === 0) || (delta < 0 && c === 2)
					? 0
					: Math.abs(delta));
		}

		for (let pane = 0; pane < 3; pane++) {
			png.data[index + (4 * width * pane) + 3] = 255;
		}
	}

	if (!total) {
		throw new Error('No visible pixels.');
	}

	return {error: diff / total, png};
}
