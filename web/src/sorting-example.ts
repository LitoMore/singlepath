import {
	limits,
	measureRing,
	orderAreas,
	readingRows,
	type Area,
} from '../../scripts/area-order.ts';
import {examples} from './examples.ts';

const bloom = / d="([^"]+)"/u.exec(examples['bloom.svg'])![1];
const circle = (x: number, y: number, r: number) =>
	`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const dots = Array.from({length: 8}, (_, i) => {
	const angle = (i * Math.PI) / 4;
	return circle(12 + (8 * Math.sin(angle)), 12 - (8 * Math.cos(angle)), 1.55);
}).join('');

export const layouts = {
	bloom,
	center: bloom + circle(12, 12, 1.94),
	grid: 'M13 13h8v8h-8ZM4 4h6v6h-6ZM4 14h6v6h-6ZM14 4h6v6h-6Z',
	offset: dots,
};
export const titles = {
	bloom: 'Bloom', center: 'With center', grid: 'Grid', offset: 'Move a dot',
};
export type Layout = keyof typeof layouts;
export const steps = ['Centroids', 'Center', 'Radii', 'Angles', 'Check', 'Order'] as const;
export type Step = (typeof steps)[number];
export type Example = {parts: Area[]; samples: Array<Array<[number, number]>>};
export const format = (n: number) => Number(n.toFixed(2)).toFixed(2);
export const percent = (n: number) => (n > 0 && n < 0.0001 ? '<0.01%' : format(100 * n) + '%');
export const degrees = (a: number) => format(((Math.round((a * 18_000) / Math.PI) / 100) + 360) % 360) + '°';

export function measureExample(example: Example, offset: number | undefined, selection: number | undefined) {
	const initial = orderAreas(example.parts, 'auto');
	const top = initial[0];
	const distance = offset ?? 0;
	const parts = example.parts.map(p => (p.id === top.id ? {...p, y: p.y + distance} : p));
	const ordered = orderAreas(parts, 'auto');
	const ring = measureRing(parts);
	const {cx, cy, rim, core, nearest, regular} = ring;
	const selected = parts[selection ?? (offset === undefined ? initial[1].id : top.id)];
	const point = [...rim, ...core].find(p => p.part === selected)!;
	const start = rim.findIndex(p => Math.abs(p.angle) === nearest);
	const index = core.includes(point) ? start : rim.indexOf(point);
	const current = rim[index];
	const next = rim[(index + 1) % rim.length];
	const gap = (next.angle - current.angle + (2 * Math.PI)) % (2 * Math.PI);
	const rows = readingRows(parts).map(([anchor]) => ({y: anchor.y, height: anchor.height * limits.row}));
	const shift = (p: Area) => (p.id === top.id ? distance : 0);
	const samples = example.samples[selected.id].map(([x, y]) => ({x, y: y + shift(selected)}));
	const edges = samples.map((a, i) => {
		const b = samples[(i + 1) % samples.length];
		const cross = (a.x * b.y) - (b.x * a.y);
		return {cross, mx: (a.x + b.x) * cross, my: (a.y + b.y) * cross};
	});
	const sum = (key: 'cross' | 'mx' | 'my') => edges.reduce((total, edge) => total + edge[key], 0);
	return {
		parts,
		initial,
		ordered,
		ring,
		selected,
		point,
		current,
		next,
		gap,
		rows,
		shift,
		samples,
		area: sum('cross') / 2,
		mx: sum('mx'),
		my: sum('my'),
		cross: edges[0].cross,
		dx: selected.x - cx,
		dy: selected.y - cy,
		decision: regular ? 'Clockwise' : 'Reading order',
	};
}

export type Measurements = ReturnType<typeof measureExample>;
