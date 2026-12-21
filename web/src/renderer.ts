import {initWasm, Resvg as Renderer} from '@resvg/resvg-wasm';
import renderURL from '@resvg/resvg-wasm/index_bg.wasm?url';

// The synchronous renderer must be ready before the module exports it.
// eslint-disable-next-line unicorn/no-top-level-side-effects
await initWasm(fetch(renderURL));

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

export class Preview {
	readonly width: number;
	readonly height: number;
	readonly data: Uint8ClampedArray;
	constructor({width, height}: {width: number; height: number}) {
		this.width = width;
		this.height = height;
		this.data = new Uint8ClampedArray(width * height * 4);
	}
}
