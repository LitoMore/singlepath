import {validPath, Review} from './input.ts';
import type {Area} from './area-order.ts';
import {containment} from './runtime.ts';

type Point = [number, number];
type Segment = {start: Point; end: Point; controls: Point[]};

// Skia simplifies to disjoint contours with even-odd fill. Both runtimes
// must emit nonzero SVG, including when an island sits inside a hole.
function contour(d: string, samples?: Point[]) {
	const segments: Segment[] = [];
	let area = 0;
	let momentX = 0;
	let momentY = 0;
	let top = Infinity;
	let bottom = -Infinity;
	let sample: Point = [0, 0];
	let longest = 0;
	function edge(a: Point, b: Point) {
		samples?.push(a);
		const cross = (a[0] * b[1]) - (a[1] * b[0]);
		area += cross;
		momentX += (a[0] + b[0]) * cross;
		momentY += (a[1] + b[1]) * cross;
		top = Math.min(top, a[1]);
		bottom = Math.max(bottom, a[1]);
		const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
		if (length <= longest) {
			return;
		}

		longest = length;
		sample = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
	}

	validPath(d).abs().iterate(([command, ...values], _, x, y) => {
		if (command === 'M' || command === 'Z') {
			return;
		}

		if (command !== 'L' && command !== 'Q' && command !== 'C') {
			throw new Review('Unexpected contour command ' + command);
		}

		const start: Point = [x, y];
		const end = values.slice(-2) as Point;
		const controls: Point[] = [];
		for (let i = 0; i < values.length - 2; i += 2) {
			controls.push([values[i], values[i + 1]]);
		}

		segments.push({start, end, controls});
		// Sample curves for nesting, orientation and centroids. The
		// exported contours keep the original control points.
		const steps = controls.length > 0 ? 12 : 1;
		let previous = start;
		for (let i = 1; i <= steps; i++) {
			const t = i / steps;
			const s = 1 - t;
			const coord = (k: number) => controls.length === 0
				? end[k]
				: (controls.length === 1
					? (s * s * start[k]) + (2 * s * t * controls[0][k]) + (t * t * end[k])
					: (s * s * s * start[k]) + (3 * s * s * t * controls[0][k])
						+ (3 * s * t * t * controls[1][k]) + (t * t * t * end[k]));
			const point: Point = [coord(0), coord(1)];
			edge(previous, point);
			previous = point;
		}
	});

	const last = segments.at(-1);
	if (!last) {
		throw new Review('Empty contour.');
	}

	const {end} = last;
	edge(end, segments[0].start);
	function reverse() {
		return 'M' + end.join(' ') + segments.toReversed()
			.map(({start, controls}) =>
				'LQC'[controls.length] + [...controls.toReversed(), start].flat().join(' '),
			)
			.join('') + 'Z';
	}

	return {
		area, d, sample, reverse, momentX, momentY, height: bottom - top,
	};
}

// The interactive examples use the same edges as the centroid calculation.
export function sampleContour(d: string) {
	const points: Point[] = [];
	contour(d, points);
	const [x, y] = points.at(-1)!;
	if (x === points[0][0] && y === points[0][1]) {
		points.pop();
	}

	return points;
}

export function areas(d: string): Area[] {
	const parts = d.match(/M[^M]+/gu) ?? [];
	if (parts.length < 2) {
		return parts.map(data => ({
			d: data, id: 0, x: 0, y: 0, height: 0,
		}));
	}

	const contains = containment();
	const contours = parts.map(part => ({...contour(part), inside: contains(part)}))
		.toSorted((a, b) => Math.abs(b.area) - Math.abs(a.area));
	// Larger contours precede their children. Each hole belongs to its
	// nearest outer contour, while each nested island starts a new area.
	const result: Array<Area & {weight: number}> = [];
	const owners: Array<{id: number; hole?: Area['hole']}> = [];
	for (const [index, current] of contours.entries()) {
		let parent = index - 1;
		while (parent >= 0 && !contours[parent].inside(...current.sample)) {
			parent--;
		}

		const owner = owners[parent];
		const isHole = owner !== undefined && !owner.hole;
		const isForward = isHole !== (current.area > 0);
		const id = isHole ? owner.id : result.length;
		const scale = 3 * current.area;
		owners.push({
			id,
			hole: isHole
				? {
					id: index,
					parent: id,
					x: scale ? current.momentX / scale : current.sample[0],
					y: scale ? current.momentY / scale : current.sample[1],
					height: current.height,
				}
				: undefined,
		});
		if (!isHole) {
			result.push({
				id, hole: owner?.hole, d: '', x: 0, y: 0, weight: 0, height: current.height,
			});
		}

		// Subtract the moments of holes regardless of their incoming winding.
		const part = result[id];
		const sign = isForward ? 1 : -1;
		part.d += isForward ? current.d : current.reverse();
		part.weight += current.area * sign;
		part.x += current.momentX * sign;
		part.y += current.momentY * sign;
	}

	for (const part of result) {
		if (!part.weight) {
			continue;
		}

		part.x /= 3 * part.weight;
		part.y /= 3 * part.weight;
	}

	return result;
}
