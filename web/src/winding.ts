// PathKit simplifies to non-intersecting even-odd contours. SVG output uses
// nonzero fill, so holes must run opposite to their immediate containers.
type Point = [number, number];
type Segment = {start: Point; end: Point; controls: Point[]};

function contour(d: string) {
	const commands = d.match(/[CLMQ][^CLMQZ]*/gu);
	if (!commands) {
		throw new Error('Invalid contour.');
	}

	let current: Point = [0, 0];
	const segments: Segment[] = [];
	let area = 0;
	const samples: Point[] = [];
	for (const command of commands) {
		const numbers = command.slice(1).trim().split(/[ ,]+/u).map(Number);
		if (numbers.some(n => !Number.isFinite(n))) {
			throw new Error('Invalid coordinates.');
		}

		const end = numbers.slice(-2) as Point;
		const controls: Point[] = [];
		for (let i = 0; i < numbers.length - 2; i += 2) {
			controls.push([numbers[i], numbers[i + 1]]);
		}

		if (!command.startsWith('M')) {
			segments.push({start: current, end, controls});
			const [x, y] = current;
			const [u, v] = end;
			// Integrate the signed area along quadratic and cubic segments by sampling.
			const steps = controls.length > 0 ? 12 : 1;
			let previous = current;
			for (let i = 1; i <= steps; i++) {
				const t = i / steps;
				const s = 1 - t;
				const coord = (a: number, b: number, k: number) =>
					controls.length === 0
						? b
						: (controls.length === 1
							? (s * s * a) + (2 * s * t * controls[0][k]) + (t * t * b)
							: (s * s * s * a)
								+ (3 * s * s * t * controls[0][k])
								+ (3 * s * t * t * controls[1][k])
								+ (t * t * t * b));
				const point: Point = [coord(x, u, 0), coord(y, v, 1)];
				area += (previous[0] * point[1]) - (previous[1] * point[0]);
				samples.push([
					(previous[0] + point[0]) / 2,
					(previous[1] + point[1]) / 2,
				]);
				previous = point;
			}
		}

		current = end;
	}

	const {start: origin} = segments[0];
	area += (current[0] * origin[1]) - (current[1] * origin[0]);
	const reversed = () =>
		'M'
		+ current.join(' ')
		+ segments
			.toReversed()
			.map(
				({start, controls}) =>
					'LQC'[controls.length]
					+ [...controls.toReversed(), start].flat().join(' '),
			)
			.join('')
			+ 'Z';
	return {
		area,
		d,
		reversed,
		path: new Path2D(d),
		point: samples[0],
	};
}

export function orient(d: string) {
	const parts = d.match(/M[^M]+/gu) ?? [];
	if (parts.length <= 1) {
		return d;
	}

	const ctx = new OffscreenCanvas(1, 1).getContext('2d')!;
	const contours = parts.map(part => contour(part));
	return contours
		.map(c => {
			const depth = contours.filter(
				other =>
					Math.abs(other.area) > Math.abs(c.area)
					&& ctx.isPointInPath(other.path, ...c.point),
			).length;
			return (depth % 2 === 0) === (c.area > 0) ? c.d : c.reversed();
		})
		.join('');
}
