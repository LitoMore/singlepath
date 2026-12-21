import init, {type Path} from 'pathkit-wasm';
import pathURL from 'pathkit-wasm/bin/pathkit.wasm?url';

const response = await fetch(pathURL);
const kit = await init({wasmBinary: await response.arrayBuffer()});

export const PathOp = {
	Difference: kit.PathOp.DIFFERENCE,
	Intersect: kit.PathOp.INTERSECT,
	Union: kit.PathOp.UNION,
};
export const FillType = {EvenOdd: kit.FillType.EVENODD};
export const StrokeCap = {
	Round: kit.StrokeCap.ROUND,
	Butt: kit.StrokeCap.BUTT,
	Square: kit.StrokeCap.SQUARE,
};
export const StrokeJoin = {
	Round: kit.StrokeJoin.ROUND,
	Miter: kit.StrokeJoin.MITER,
	Bevel: kit.StrokeJoin.BEVEL,
};

// Each synchronous conversion owns its native handles, including intermediate shapes.
const handles: Path[] = [];
export function dispose() {
	for (const path of handles) {
		path.delete();
	}

	handles.length = 0;
}

export class Path2D {
	readonly #native: Path;
	constructor(input?: string | Path2D) {
		const path =
			input instanceof Path2D
				? input.#native.copy()
				: (input === undefined
					? kit.NewPath()
					: kit.FromSVGString(input));
		if (!path) {
			throw new Error('Cannot parse path geometry.');
		}

		this.#native = path;
		handles.push(path);
	}

	setFillType(type: unknown) {
		this.#native.setFillType(type);
	}

	op(other: Path2D, op: unknown) {
		return this.#native.op(other.#native, op) ? this : null;
	}

	transform({a, b, c, d, e, f}: {a: number; b: number; c: number; d: number; e: number; f: number}) {
		this.#native.transform([a, c, e, b, d, f, 0, 0, 1]);
		return this;
	}

	stroke({miterLimit, ...options}: {miterLimit?: number}) {
		return this.#native.stroke({...options, miter_limit: miterLimit})
			? this
			: null;
	}

	simplify() {
		if (!this.#native.simplify()) {
			throw new Error('Cannot simplify this shape.');
		}

		return this;
	}

	toSVGString() {
		return this.#native.toSVGString();
	}
}

export const CanvasPath = globalThis.Path2D;

export function canvasContext(width: number) {
	return new OffscreenCanvas(width, width).getContext('2d', {willReadFrequently: true})!;
}

export function containment() {
	const context = canvasContext(1);
	return (d: string) => {
		const path = new CanvasPath(d);
		return (x: number, y: number) => context.isPointInPath(path, x, y);
	};
}

export function readFileSync(): never {
	throw new Error('Choose a bundled profile.');
}
