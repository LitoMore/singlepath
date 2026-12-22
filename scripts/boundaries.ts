import {pixels} from './compare.ts';
import {similarPaints, type paintMap} from './cutout.ts';
import {ns} from './input.ts';
import type {Source} from './types.ts';

export const overlapThreshold = 0.01;

type PaintMap = ReturnType<typeof paintMap>;

// Composite each original color once at half opacity. Only overlaps exceed
// half coverage. Ignore isolated pixels where adjacent outlines nearly meet.
export function overlapMap({masks, matrix, size}: PaintMap & {masks: string[]}) {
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

export function boundaries(source: Source, {paints, labels, size}: PaintMap) {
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
