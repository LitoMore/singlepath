import test from 'node:test';
import {readFileSync} from 'node:fs';
import {svgPathBbox} from 'svg-path-bbox';
import svgpath from 'svgpath';
import {Review, splitAreas, splitAreasCanvas} from '../scripts/index.ts';

const bloom = / d="([^"]+)"/u.exec(readFileSync(new URL('../fixtures/bloom.svg', import.meta.url), 'utf8'))![1];

function petal(d: string) {
	const [left, top, right, bottom] = svgPathBbox(d);
	const angle = Math.atan2(left + right - 24, 24 - top - bottom);
	return (Math.round(angle * 6 / Math.PI) + 12) % 12;
}

await test('auto starts at twelve and follows Bloom clockwise across small rotations', (t: test.TestContext) => {
	const clockwise = Array.from({length: 12}, (_, i) => i);
	for (const angle of [0, -0.05, 0.05]) {
		const path = svgpath(bloom).rotate(angle, 12, 12).toString();
		const auto = splitAreas(path);
		t.assert.deepStrictEqual(auto.map(d => petal(d)), clockwise);
		t.assert.deepStrictEqual(auto, splitAreas(path, 24, {order: 'auto'}));
		t.assert.deepStrictEqual(auto, splitAreas(path, 24, {order: 'clockwise'}));
		t.assert.deepStrictEqual(splitAreas(path, 24, {order: 'counterclockwise'}), [auto[0], ...auto.slice(1).toReversed()]);
	}
});

await test('a central island follows the full ring', (t: test.TestContext) => {
	const parts = splitAreas(bloom + 'M11 11H13V13H11Z', 24, {order: 'auto'});
	t.assert.deepStrictEqual(svgPathBbox(parts.at(-1)!), [11, 11, 13, 13]);
	t.assert.deepStrictEqual(parts.slice(0, -1).map(d => petal(d)), Array.from({length: 12}, (_, i) => i));
});

await test('the default order reads a 2×2 grid by row even when the right shapes are larger', (t: test.TestContext) => {
	const squares = ['M1 1h4v4H1Z', 'M10 0h6v6H10Z', 'M1 11h4v4H1Z', 'M10 10h6v6H10Z'];
	const path = squares.toReversed().join('');
	const parts = splitAreas(path, 16);
	t.assert.deepStrictEqual(parts.map(d => svgPathBbox(d)), squares.map(d => svgPathBbox(d)));
	t.assert.deepStrictEqual(parts, splitAreas(path, 16, {order: 'reading'}));
});

await test('islands stay after their enclosing area even when higher on the canvas', (t: test.TestContext) => {
	const path = 'M0 0H16V24H0ZM1 1V23H15V1ZM2 2H5V6H2ZM18 10H24V14H18Z';
	for (const order of ['auto', 'reading', 'clockwise', 'counterclockwise'] as const) {
		const parts = splitAreas(path, 24, {order});
		const outer = parts.findIndex(d => d.match(/M/gu)?.length === 2);
		t.assert.notStrictEqual(outer, -1);
		t.assert.deepStrictEqual(svgPathBbox(parts[outer + 1]), [2, 2, 5, 6]);
	}
});

await test('Canvas uses the same geometry and ordering for holes, islands and petals', (t: test.TestContext) => {
	const nested = 'M0 0H16V16H0ZM2 2V14H14V2ZM4 4H6V6H4Z';
	t.assert.deepStrictEqual(splitAreasCanvas(nested, 16), splitAreas(nested, 16));
	for (const order of ['auto', 'reading', 'clockwise', 'counterclockwise'] as const) {
		t.assert.deepStrictEqual(splitAreasCanvas(bloom, 24, {order}), splitAreas(bloom, 24, {order}));
	}
});

await test('Canvas rejects invalid inputs and checks the requested viewport', (t: test.TestContext) => {
	const path = 'M24 24H32V32H24Z';
	t.assert.throws(() => splitAreasCanvas(path, 0), /Invalid canvas size/u);
	t.assert.strictEqual(splitAreasCanvas(path, 32).length, 1);
	// The previous 32-unit render must not leave pixels in a 24-unit viewport.
	t.assert.throws(() => splitAreasCanvas(path), /No visible pixels/u);
	t.assert.throws(() => splitAreasCanvas('M0 0H24V24H0ZM0 0V24H24V0Z'), Review);
});

await test('the frame comes first, then each cell and its four dots in the selected order', (t: test.TestContext) => {
	const path = / d="([^"]+)"/u.exec(readFileSync(new URL('../fixtures/cells.svg', import.meta.url), 'utf8'))![1];
	const indices = {
		auto: [0, 1, 2, 3],
		reading: [0, 1, 2, 3],
		clockwise: [1, 3, 2, 0],
		counterclockwise: [1, 0, 2, 3],
	};
	for (const order of ['auto', 'reading', 'clockwise', 'counterclockwise'] as const) {
		const parts = splitAreas(path, 24, {order});
		t.assert.strictEqual(parts[0].match(/M/gu)?.length, 5);
		const positions = parts.slice(1).map(d => svgPathBbox(d).slice(0, 2).map(n => Math.floor(n)));
		const offset = (index: number) => [index % 2, Math.floor(index / 2)];
		const expected = indices[order].flatMap(cell => indices[order].map(dot =>
			offset(cell).map((value, axis) => 3 + (11 * value) + (4 * offset(dot)[axis])),
		));
		t.assert.deepStrictEqual(positions, expected);
		t.assert.deepStrictEqual(splitAreasCanvas(path, 24, {order}), parts);
	}
});

await test('hole positions determine order even when islands are offset, nested or absent', (t: test.TestContext) => {
	const frame = 'M0 0H24V24H0ZM1 1V23H7V1ZM9 1V23H15V1ZM17 1V23H23V1Z';
	const nested = 'M2 16H6V22H2ZM2.5 17V21H5.5V17ZM3 18H5V20H3Z';
	const right = 'M18 2H21V4H18Z';
	const parts = splitAreas(frame + right + nested);
	t.assert.deepStrictEqual(parts.map(d => svgPathBbox(d)), [[0, 0, 24, 24], [2, 16, 6, 22], [3, 18, 5, 20], [18, 2, 21, 4]]);
});
