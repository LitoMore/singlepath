// Vite substitutes the browser implementations for the conversion worker.
import {createCanvas, Path2D} from '@napi-rs/canvas';

export {readFileSync} from 'node:fs';
export {
	Path2D, Path2D as CanvasPath, PathOp, FillType, StrokeJoin, StrokeCap,
} from '@napi-rs/canvas';

export function canvasContext(width: number) {
	return createCanvas(width, width).getContext('2d');
}

export function containment() {
	const context = canvasContext(1);
	return (d: string) => {
		const path = new Path2D(d);
		return (x: number, y: number) => context.isPointInPath(path, x, y);
	};
}
