export type Pixels = Uint8Array | Uint8ClampedArray;

// Area checks need the same relative alpha error as previews, without a PNG.
export function alphaDifference(a: Pixels, b: Pixels, width: number) {
	if (a.length !== b.length || a.length !== 4 * width * width) {
		throw new Error('Expected matching square previews.');
	}

	let diff = 0;
	let total = 0;
	for (let i = 3; i < a.length; i += 4) {
		total += Math.max(a[i], b[i]);
		diff += Math.abs(a[i] - b[i]);
	}

	if (!total) {
		throw new Error('No visible pixels.');
	}

	return diff / total;
}
