// Vite substitutes the browser implementations for the conversion worker.
export {readFileSync} from 'node:fs';
export {
	Path2D, PathOp, FillType, StrokeJoin, StrokeCap,
} from '@napi-rs/canvas';
export {Resvg} from '@resvg/resvg-js';
export {PNG} from 'pngjs';
