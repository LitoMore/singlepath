import {orderAreas, type AreaOrder} from './area-order.ts';
import {compare} from './compare.ts';
import {validPath, Review, ns} from './input.ts';
import {Path2D} from './runtime.ts';
import {areas} from './winding.ts';

// Separate filled islands after resolving overlaps. Preserve holes and
// check the individual paths rendered together against the input.
export function splitGeometry(d: string, size = 24) {
	if (!Number.isSafeInteger(size) || size < 1 || size > 16_384) {
		throw new Error('Invalid canvas size.');
	}

	const path = validPath(d);
	const original = path.toString();
	const shape = new Path2D(path.unarc().toString()).simplify();
	const parts = areas(shape.toSVGString());
	const render = (paths: string[]) =>
		`<svg xmlns="${ns}" viewBox="0 0 ${size} ${size}">`
		+ paths.map(data => `<path d="${data}"/>`).join('')
		+ '</svg>';
	if (parts.length === 0 || compare(render([original]), render(parts.map(part => part.d))).error > 0.005) {
		throw new Review('Splitting areas changed the silhouette.');
	}

	return parts;
}

export function splitAreas(d: string, size = 24, {order = 'auto'}: {order?: AreaOrder} = {}) {
	return orderAreas(splitGeometry(d, size), order).map(part => part.d);
}
