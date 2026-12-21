export type AreaOrder = 'auto' | 'clockwise' | 'counterclockwise' | 'reading';

type Position = {
	id: number;
	x: number;
	y: number;
	height: number;
};

export type Area = Position & {
	hole?: (Position & {parent: number}) | undefined;
	d: string;
};

const turn = 2 * Math.PI;
const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

export const limits = {
	center: 0.2, radius: 0.12, gap: 0.25, alignment: 0.2, tie: 0.02, row: 0.4,
};

export function readingRows<T extends Position>(parts: T[]) {
	const pending = parts.toSorted((a, b) => a.y - b.y || a.x - b.x);
	const rows: T[][] = [];
	// Anchor each row once. Pairwise "close enough" comparisons are not transitive.
	for (let i = 0; i < pending.length;) {
		const anchor = pending[i];
		const row = [anchor];
		i++;
		while (i < pending.length && pending[i].y - anchor.y <= anchor.height * limits.row) {
			row.push(pending[i++]);
		}

		rows.push(row);
	}

	return rows;
}

function readingOrder<T extends Position>(parts: T[]) {
	return readingRows(parts).flatMap(row => row.toSorted((a, b) => a.x - b.x || a.y - b.y || a.id - b.id));
}

// The guide displays these same measurements for each example.
export function measureRing<T extends Position>(parts: T[]) {
	const cx = mean(parts.map(p => p.x));
	const cy = mean(parts.map(p => p.y));
	const polar = parts.map(part => ({
		part,
		radius: Math.hypot(part.x - cx, part.y - cy),
		// SVG y increases downwards. Measure clockwise from twelve o'clock.
		angle: Math.atan2(part.x - cx, cy - part.y),
	}));
	const center = mean(polar.map(p => p.radius)) * limits.center;

	const core = polar.filter(p => p.radius < center);
	const rim = polar.filter(p => p.radius >= center)
		.toSorted((a, b) => a.angle - b.angle || a.radius - b.radius);
	const pitch = turn / rim.length;
	let nearest = Math.PI;
	for (const point of rim) {
		nearest = Math.min(nearest, Math.abs(point.angle));
	}

	const radius = mean(rim.map(p => p.radius));
	let radiusError = 0;
	let gapError = 0;
	for (const [i, point] of rim.entries()) {
		const next = rim[i + 1]?.angle ?? (rim[0].angle + turn);
		radiusError = Math.max(radiusError, Math.abs((point.radius / radius) - 1));
		gapError = Math.max(gapError, Math.abs(((next - point.angle) / pitch) - 1));
	}

	// Four diagonal corners usually form a 2×2 grid.
	const isAligned = rim.length !== 4 || nearest <= pitch * limits.alignment;
	const isRegular = core.length <= 1 && rim.length >= 4 && isAligned
		&& radiusError <= limits.radius && gapError <= limits.gap;
	return {
		cx, cy, center, core, rim, pitch, nearest, radius, radiusError, gapError, aligned: isAligned, regular: isRegular,
	};
}

function aroundCenter<T extends Position>(parts: T[], order: AreaOrder) {
	const {center, regular, rim, core, nearest, pitch} = measureRing(parts);
	if (!center || (order === 'auto' && !regular)) {
		return;
	}

	// Resolve near ties to the right of twelve before choosing the direction.
	const start = rim.findLastIndex(p => Math.abs(p.angle) <= nearest + (pitch * limits.tie));
	const step = order === 'counterclockwise' ? -1 : 1;
	const ring = rim.map((_, i) => rim[(start + (step * i) + rim.length) % rim.length].part);
	return [...ring, ...readingOrder(core.map(p => p.part))];
}

export function orderAreas(parts: Area[], order: AreaOrder) {
	if (!['auto', 'clockwise', 'counterclockwise', 'reading'].includes(order)) {
		throw new Error('Unknown area order.');
	}

	const groups = Map.groupBy(parts, part => part.hole?.parent);

	function sorted<T extends Position>(group: T[]) {
		if (group.length < 2) {
			return group;
		}

		return order === 'reading' ? readingOrder(group) : aroundCenter(group, order) ?? readingOrder(group);
	}

	// Holes control traversal but never become selectable areas themselves.
	function siblingsOf(parent?: number) {
		const group = groups.get(parent) ?? [];
		if (parent === undefined || group.length < 2) {
			return sorted(group);
		}

		const cells = Map.groupBy(group, part => part.hole!.id);
		const holes = Array.from(cells.values(), islands => islands[0].hole!);
		return sorted(holes).flatMap(hole => sorted(cells.get(hole.id)!));
	}

	const stack = siblingsOf().toReversed();
	const result = [];
	while (stack.length > 0) {
		const part = stack.pop()!;
		result.push(part);
		stack.push(...siblingsOf(part.id).toReversed());
	}

	return result;
}
