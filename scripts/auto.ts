import {pixels} from './compare.ts';
import {similarPaints} from './cutout.ts';
import {analyzePaints} from './geometry.ts';
import {ns} from './input.ts';
import type {Decision, Profile, Source} from './types.ts';

type Candidate = {output: string; report: Decision};
type PaintMap = ReturnType<typeof analyzePaints>;

// Composite each original color once at half opacity. Only overlaps exceed
// half coverage. Ignore isolated pixels where adjacent outlines nearly meet.
function overlapMap({masks, matrix, size}: PaintMap) {
	const paths = masks.map(d => `<path d="${d}"/>`).join('');
	const xml = `<svg xmlns="${ns}" viewBox="0 0 ${size} ${size}"><g transform="matrix(${matrix})" fill-opacity=".5" shape-rendering="crispEdges">${paths}</g></svg>`;
	const rgba = pixels(xml, size);
	let covered = 0;
	let shared = 0;
	for (let i = 3; i < rgba.length; i += 4) {
		if (rgba[i] === 0) {
			continue;
		}

		covered++;
		if (rgba[i] > 160) {
			shared++;
		}
	}

	return covered ? shared / covered : 0;
}

function boundaries(source: Source, {paints, labels, size}: PaintMap) {
	const seams: number[] = [];
	const outline = new Uint32Array(paints.length + 1);
	const distinct = new Map<number, {a: number; b: number; length: number; visible: boolean}>();
	let perimeter = 0;
	function check(i: number, j: number) {
		const a = labels[i];
		const b = labels[j];
		if (a === b) {
			return;
		}

		if (!a || !b) {
			outline[a || b]++;
			perimeter++;
			return;
		}

		const key = (Math.min(a, b) * (paints.length + 1)) + Math.max(a, b);
		let pair = distinct.get(key);
		if (!pair) {
			pair = {
				a, b, length: 0, visible: !similarPaints(paints[a - 1], paints[b - 1], source),
			};
			distinct.set(key, pair);
		}

		if (!pair.visible) {
			return;
		}

		pair.length++;
		seams.push(i);
	}

	// The paint map has a two-pixel transparent margin on all sides.
	for (let i = size; i < labels.length - size; i++) {
		check(i, i + 1);
		check(i, i + size);
	}

	return {
		size, seams, outline, perimeter, pairs: distinct,
	};
}

// A cutout produces one edge and a gap produces two. Measure nearby alpha
// contrast so either can preserve the original color boundary at icon size.
function contrast(output: string, profile: Profile, {seams, size}: ReturnType<typeof boundaries>, width: number) {
	const data = pixels(output, width);
	const scale = (width * (1 - (2 * profile.padding / profile.size))) / (size - 4);
	const coordinate = (n: number) => Math.floor(((n + 0.5 - (size / 2)) * scale) + (width / 2));
	let sum = 0;
	for (const i of seams) {
		const x = coordinate(i % size);
		const y = coordinate(Math.floor(i / size));
		let min = 255;
		let max = 0;
		for (let row = Math.max(0, y - 1); row <= Math.min(width - 1, y + 1); row++) {
			for (let column = Math.max(0, x - 1); column <= Math.min(width - 1, x + 1); column++) {
				const alpha = data[(((row * width) + column) * 4) + 3];
				min = Math.min(min, alpha);
				max = Math.max(max, alpha);
			}
		}

		sum += max - min;
	}

	return sum / (255 * seams.length);
}

export function rankTreatments<T extends Candidate>(source: Source, profile: Profile, candidates: T[]) {
	const map = analyzePaints(source);
	const edges = boundaries(source, map);
	const {seams, outline, perimeter, pairs} = edges;
	const overlap = overlapMap(map);
	const isLayered = overlap > 0.01;
	function evaluate({output, report}: T): Record<string, number> {
		const {strategy, gapMode, color} = report;
		if (seams.length === 0) {
			return {'No shared boundary': strategy === 'union' ? 100 : 0};
		}

		if (strategy === 'union') {
			return {'Solid silhouette': 30};
		}

		const small = (contrast(output, profile, edges, 16) + contrast(output, profile, edges, 24)) / 2;
		if (strategy === 'gap') {
			const placement = (gapMode === 'layered') === isLayered ? 10 : 0;
			return {'Base score': 65, 'Gap placement': placement, 'Small-size contrast': 20 * small};
		}

		const removed = new Set(Array.isArray(color) ? color : [color]);
		const lost = map.paints.reduce((n, paint, i) => n + (removed.has(paint) ? outline[i + 1] : 0), 0);
		// A paint against transparency also owns part of a silhouette, even
		// when that silhouette is an isolated dot inside a larger hole.
		const outlineScore = lost ? 15 * (1 - (lost / perimeter)) : 40;
		// Removing both sides of a seam loses the detail between them.
		let retained = 0;
		for (const {a, b, length} of pairs.values()) {
			if (removed.has(map.paints[a - 1]) !== removed.has(map.paints[b - 1])) {
				retained += length;
			}
		}

		return {'Boundaries kept': 35 * retained / seams.length, 'Outline preserved': outlineScore, 'Small-size contrast': 25 * small};
	}

	const ranked = candidates.map(candidate => {
		const points = evaluate(candidate);
		const score = Math.round(Object.values(points).reduce((sum, value) => sum + value, 0));
		return {candidate, score, points};
	}).toSorted((a, b) => b.score - a.score);
	const best = ranked[0];
	const {strategy, gapMode} = best.candidate.report;
	const next = ranked.find(item => item.candidate.report.strategy !== strategy);
	const margin = best.score - (next?.score ?? 0);
	const confidence = best.score < 75 || margin < 5 ? 'low' : (margin < 15 ? 'medium' : 'high');
	const reasons = {
		union: seams.length > 0 ? 'Other treatments could not preserve the color boundaries.' : 'No distinct colors share a visible boundary.',
		cutout: 'Removing the suggested paint preserves the interior detail.',
		gap: gapMode === 'layered' ? 'Keep the upper layers intact.' : 'Share the gap between adjacent shapes.',
	};
	const scores = Object.fromEntries(ranked.map(({candidate: {report}, score}) =>
		[report.gapMode ? 'gap-' + report.gapMode : report.strategy, score],
	));
	return {
		ranked,
		analysis() {
			const contacts: Array<[number, number]> = [];
			for (const {a, b, visible} of pairs.values()) {
				if (visible) {
					contacts.push([a - 1, b - 1]);
				}
			}

			return {
				size: map.size,
				paints: map.paints,
				diagram: map.diagram(contacts),
				outline,
				perimeter,
				seams: seams.length,
				overlap,
				margin,
			};
		},
		recommendation: {
			strategy, gapMode, confidence, reason: reasons[strategy], scores,
		},
	};
}
