import {alphaDifference, type Pixels} from './alpha.ts';
import {orderAreas, type Area, type AreaOrder} from './area-order.ts';
import {validPath, Review} from './input.ts';
import {Path2D} from './runtime.ts';
import {areas} from './winding.ts';

const width = 512;
export type AreaOptions = {order?: AreaOrder};
type Renderer = (paths: string[], size: number, width: number) => Pixels;

// Resolve overlaps before splitting islands. Render each result separately
// so an incorrectly grouped hole cannot disappear into a compound path.
export function checkedAreas(d: string, size: number, render: Renderer) {
	if (!Number.isSafeInteger(size) || size < 1 || size > 16_384) {
		throw new Error('Invalid canvas size.');
	}

	const path = validPath(d);
	const original = path.toString();
	const shape = new Path2D(path.unarc().toString()).simplify();
	const parts = areas(shape.toSVGString());
	if (parts.length === 0 || alphaDifference(
		render([original], size, width),
		render(parts.map(part => part.d), size, width),
		width,
	) > 0.005) {
		throw new Review('Splitting areas changed the silhouette.');
	}

	return parts;
}

export function orderedPaths(parts: Area[], {order = 'auto'}: AreaOptions = {}) {
	return orderAreas(parts, order).map(part => part.d);
}
