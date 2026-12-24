import type {Source, Layer} from './types.ts';
import {pixels} from './compare.ts';
import {ns} from './input.ts';

// Compare opaque sRGB paints in Oklab. currentColor has no fixed RGB value.
function oklab(hex: string) {
	if (!/^#[0-9a-f]{6}$/u.test(hex)) {
		return null;
	}

	const [r, g, b] = [1, 3, 5].map(i => {
		const x = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
		return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
	});
	const l = Math.cbrt((0.4122214708 * r) + (0.5363325363 * g) + (0.0514459929 * b));
	const m = Math.cbrt((0.2119034982 * r) + (0.6806995451 * g) + (0.1073969566 * b));
	const s = Math.cbrt((0.0883024619 * r) + (0.2817188376 * g) + (0.6299787005 * b));
	return [
		(0.2104542553 * l) + (0.793617785 * m) - (0.0040720468 * s),
		(1.9779984951 * l) - (2.428592205 * m) + (0.4505937099 * s),
		(0.0259040371 * l) + (0.7827717662 * m) - (0.808675766 * s),
	];
}

const distance = (a: number[], b: number[]) =>
	Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Bound all stops so a single matching stop cannot pull a high-contrast
// gradient into the cutout. Keep the original paints independently selectable.
function paintRange(paint: string, gradients: Source['gradients']) {
	const samples = gradients[paint]?.stops.map(stop => oklab(stop.color)) ?? [
		oklab(paint),
	];
	const colors = samples.filter(c => c !== null);
	if (colors.length !== samples.length) {
		return null;
	}

	const center = [0, 1, 2].map(
		k => colors.reduce((sum, c) => sum + c[k], 0) / colors.length,
	);
	let radius = 0;

	for (const c of colors) {
		radius = Math.max(radius, distance(center, c));
	}

	return {center, radius};
}

export function similarPaints(a: string, b: string, source: Source) {
	const first = source.translucent[a];
	const second = source.translucent[b];
	if (Math.abs((first?.opacity ?? 1) - (second?.opacity ?? 1)) > 0.06) {
		return false;
	}

	const left = paintRange(first?.paint ?? a, source.gradients);
	const right = paintRange(second?.paint ?? b, source.gradients);
	return left !== null && right !== null && distance(left.center, right.center) + left.radius + right.radius <= 0.06;
}

function includeSimilar(
	paints: string[],
	inside: string[],
	gradients: Source['gradients'],
	{
		dominant,
		edges,
		contacts,
	}: {dominant: number; edges: Uint32Array; contacts: Uint8Array},
) {
	const body = paintRange(paints[dominant - 1], gradients);
	if (!body) {
		return inside;
	}

	// These are conservative suggestion thresholds, in Oklab units.
	const contrast = 0.14;

	const distinct = (paint: string) => {
		const range = paintRange(paint, gradients);
		if (
			!range
			|| distance(range.center, body.center) - range.radius - body.radius
			< contrast
		) {
			return null;
		}

		return range;
	};

	const anchors = inside
		.map(value => distinct(value))
		.filter(c => c !== null);
	if (anchors.length === 0) {
		return inside;
	}

	// Compare only to original interior paints. Never chain fuzzy matches.
	const similarity = 0.06;
	const extra = paints.filter((paint, i) => {
		const id = i + 1;
		if (edges[id] === 0 || id === dominant || contacts[id] === 0) {
			return false;
		}

		const range = distinct(paint);
		return (
			range !== null
			&& anchors.some(
				anchor =>
					distance(anchor.center, range.center)
					+ anchor.radius
					+ range.radius
					<= similarity,
			)
		);
	});
	return [...inside, ...extra];
}

// Only treatment selection is sampled. Cutout itself still uses the vector regions.
// Use a unique solid ID for each paint so repeated colors and gradients work
// identically, regardless of the brightness or direction of a gradient.
export function paintMap(
	layers: Layer[],
	box: {w: number; h: number; cx: number; cy: number},
	visibleColors: Set<string>,
) {
	const paints = [...visibleColors];
	const ids = new Map(paints.map((paint, i) => [paint, i + 1]));
	const size = 512;
	const scale = (size - 4) / Math.max(box.w, box.h);
	const tx = (size / 2) - (box.cx * scale);
	const ty = (size / 2) - (box.cy * scale);
	const paths = layers
		.map(({shape, color}) => {
			const fill = ids.get(color)!.toString(16).padStart(6, '0');
			// Both simplified source layers and visible differences use even-odd fill.
			return `<path fill="#${fill}" d="${shape.toSVGString()}"/>`;
		})
		.join('');
	const matrix = [scale, 0, 0, scale, tx, ty].join(' ');
	const xml = `<svg xmlns="${ns}" viewBox="0 0 ${size} ${size}"><g shape-rendering="crispEdges" fill-rule="evenodd" transform="matrix(${matrix})">${paths}</g></svg>`;
	const rgba = pixels(xml, size);
	const labels = new Uint32Array(size * size);
	const seen = new Uint8Array(paints.length + 1);
	for (let i = 0; i < labels.length; i++) {
		const offset = i * 4;
		const id =
			(rgba[offset] << 16) | (rgba[offset + 1] << 8) | rgba[offset + 2];
		labels[i] = id;
		seen[id] = 1;
	}

	return {
		paints, labels, seen, size, matrix,
	};
}

export function suggestCutout(
	{paints, labels, seen, size}: ReturnType<typeof paintMap>,
	gradients: Source['gradients'],
) {
	// Flood only the transparent background connected to the frame. Existing
	// holes in the artwork must not count as exterior edges.
	const queue = new Uint32Array(labels.length);
	const visited = 0xFF_FF_FF_FF;
	let head = 0;
	let tail = 0;
	const edges = new Uint32Array(paints.length + 1);
	let perimeter = 0;
	function visit(i: number) {
		const id = labels[i];
		if (id === visited) {
			return;
		}

		if (id) {
			edges[id]++;
			perimeter++;
		} else {
			labels[i] = visited;
			queue[tail++] = i;
		}
	}

	visit(0);
	while (head < tail) {
		const i = queue[head++];
		if (i % size) {
			visit(i - 1);
		}

		if (i % size !== size - 1) {
			visit(i + 1);
		}

		if (i >= size) {
			visit(i - size);
		}

		if (i + size < labels.length) {
			visit(i + size);
		}
	}

	const inside = paints.filter(
		(_, i) => seen[i + 1] === 1 && edges[i + 1] === 0,
	);
	if (inside.length > 0 && inside.length < paints.length) {
		const dominant = edges.findIndex(n => n * 2 > perimeter);
		if (dominant < 1 || inside.length === paints.length - 1) {
			return inside;
		}

		// Require a shared boundary with the main body. A detached dot with the
		// similar color to an inner mark should keep its own silhouette.
		const contacts = new Uint8Array(paints.length + 1);
		const offsets = [-1, 1, -size, size];
		for (let i = 0; i < labels.length; i++) {
			const id = labels[i];
			if (edges[id] === 0 || id === dominant || contacts[id] !== 0) {
				continue;
			}

			if (offsets.some(offset => labels[i + offset] === dominant)) {
				contacts[id] = 1;
			}
		}

		return includeSimilar(paints, inside, gradients, {
			dominant,
			edges,
			contacts,
		});
	}

	// For an open notch or stacked shapes prefer the topmost visible paint,
	// avoiding a paint that accounts for most of the exterior.
	const fallback = paints.find(
		(_, i) => edges[i + 1] > 0 && edges[i + 1] * 2 <= perimeter,
	);
	// If only one paint registered at this resolution, protect its outline.
	return [fallback ?? paints.find((_, i) => edges[i + 1] === 0) ?? paints[0]];
}
