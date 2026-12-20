import test from 'node:test';
import {readFileSync} from 'node:fs';
import {svgPathBbox} from 'svg-path-bbox';
import svgpath from 'svgpath';
import {splitAreas} from '../scripts/index.ts';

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
