import init, {type Path} from 'pathkit-wasm';
import pathURL from 'pathkit-wasm/bin/pathkit.wasm?url';
import {initWasm, Resvg as Renderer} from '@resvg/resvg-wasm';
import renderURL from '@resvg/resvg-wasm/index_bg.wasm?url';

const [kit] = await Promise.all([
	fetch(pathURL)
		.then(async r => r.arrayBuffer())
		.then(async wasmBinary => init({wasmBinary})),
	initWasm(fetch(renderURL)),
]);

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

export function containment() {
	const context = new OffscreenCanvas(1, 1).getContext('2d')!;
	return (d: string) => {
		const path = new globalThis.Path2D(d);
		return (x: number, y: number) => context.isPointInPath(path, x, y);
	};
}

export class Resvg {
	readonly #args: ConstructorParameters<typeof Renderer>;

	constructor(...args: ConstructorParameters<typeof Renderer>) {
		this.#args = args;
	}

	render() {
		const renderer = new Renderer(...this.#args);
		try {
			const frame = renderer.render();
			try {
				return {pixels: new Uint8Array(frame.pixels)};
			} finally {
				frame.free();
			}
		} finally {
			renderer.free();
		}
	}
}

export class PNG {
	readonly width: number;
	readonly height: number;
	readonly data: Uint8ClampedArray;
	constructor({width, height}: {width: number; height: number}) {
		this.width = width;
		this.height = height;
		this.data = new Uint8ClampedArray(width * height * 4);
	}
}

export function readFileSync(): never {
	throw new Error('Choose a bundled profile.');
}
