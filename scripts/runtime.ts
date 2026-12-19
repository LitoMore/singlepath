// Vite substitutes the browser implementations for the conversion worker.
import {createCanvas, Path2D} from '@napi-rs/canvas';

export {readFileSync} from 'node:fs';
export {
	Path2D, PathOp, FillType, StrokeJoin, StrokeCap,
} from '@napi-rs/canvas';
export {Resvg} from '@resvg/resvg-js';
export {PNG} from 'pngjs';

export function containment() {
	const context = createCanvas(1, 1).getContext('2d');
	return (d: string) => {
		const path = new Path2D(d);
		return (x: number, y: number) => context.isPointInPath(path, x, y);
	};
}
