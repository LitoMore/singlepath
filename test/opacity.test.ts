import test from 'node:test';
import {
	convert,
	inspect,
	Review,
	loadProfile,
	validate,
} from '../scripts/index.ts';
import {pixels} from '../scripts/compare.ts';

const profile = loadProfile();
const svg = (body: string) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + body + '</svg>';
const square = '<rect width="24" height="24"/>';
const alpha = (xml: string, x = 12) => pixels(xml, 24)[(((12 * 24) + x) * 4) + 3];

await test('union flattens constant opacity and checks geometry independently', (t: test.TestContext) => {
	for (const attributes of [
		'opacity=".2"',
		'fill-opacity="20%"',
		'fill="#0003"',
		'fill="#00000033"',
		'fill="rgba(0,0,0,.2)"',
		'fill="rgb(0 0 0 / 20%)"',
		'style="fill-opacity:.5; opacity:.4"',
	]) {
		const xml = svg(square.replace('rect', () => 'rect ' + attributes));
		const {before, output, report} = convert(xml, profile);
		t.assert.deepStrictEqual(report.colors, ['#000000@0.2']);
		t.assert.strictEqual(alpha(before), 51);
		t.assert.strictEqual(alpha(output), 255);
		t.assert.strictEqual(report.alphaDifference, 0.8);
		t.assert.strictEqual(report.optimizationDifference, 0);
		validate(output, profile);
	}
});

await test('duotone opacity is a selectable paint for cutout and gap', (t: test.TestContext) => {
	const xml = svg('<g fill="currentColor"><rect width="24" height="24" opacity=".2"/><circle cx="12" cy="12" r="6"/></g>');
	t.assert.deepStrictEqual(inspect(xml).colors, ['currentColor@0.2', 'currentColor']);
	const automatic = convert(xml, profile);
	t.assert.strictEqual(automatic.report.auto?.strategy, 'cutout');
	t.assert.strictEqual(automatic.report.color, 'currentColor');
	const {before, output} = convert(xml, profile, {strategy: 'cutout', color: 'currentColor'});
	t.assert.strictEqual(alpha(before, 1), 51);
	t.assert.strictEqual(alpha(before), 255);
	t.assert.strictEqual(alpha(output), 0);
	t.assert.strictEqual(alpha(output, 1), 255);
	for (const options of [{strategy: 'cutout', color: 'currentColor@0.2'}, {strategy: 'gap'}, {strategy: 'union'}] as const) {
		const result = convert(xml, profile, options);
		validate(result.output, profile);
		t.assert.ok(result.report.optimizationDifference <= 0.005);
	}
});

await test('group opacity is applied once after compositing overlapping shapes', (t: test.TestContext) => {
	const xml = svg('<g opacity=".5">' + square + '<g opacity=".4">' + square + square + '</g></g><rect x="18" width="6" height="24" opacity=".5"/>');
	const {before} = convert(xml, profile, {strategy: 'union'});
	t.assert.deepStrictEqual(pixels(before, 24), pixels(xml, 24));
	t.assert.strictEqual(alpha(before), 128);
	t.assert.ok(alpha(before, 22) > 180);
});

await test('inherited fill and stroke opacity reset independently on descendants', (t: test.TestContext) => {
	const xml = svg('<style>.dim{fill-opacity:0;stroke-opacity:50%}</style><g class="dim" stroke="currentColor" stroke-width="2">'
		+ '<rect x="1" y="1" width="22" height="22" fill-opacity="1" fill="#ff000080"/>'
		+ '<path d="M2 12H22" stroke-opacity="1"/></g>');
	const {before, report} = convert(xml, profile, {strategy: 'union'});
	t.assert.deepStrictEqual(report.colors, ['#ff0000@0.501960784314', 'currentColor@0.5', 'currentColor']);
	t.assert.strictEqual(alpha(before), 255);
	t.assert.strictEqual(alpha(before, 0), 128);
});

await test('invisible paint is skipped and unresolved opacity needs review', (t: test.TestContext) => {
	const hidden = '<g opacity="0%">' + square + '</g><rect width="30" height="30" fill="transparent"/><rect width="50" height="50" fill="#f000"/>';
	t.assert.throws(() => inspect(svg(hidden)), Review);
	const xml = svg(hidden + '<circle cx="12" cy="12" r="5" stroke="red" stroke-opacity="0.0"/>');
	t.assert.deepStrictEqual(inspect(xml).colors, ['#000000']);
	validate(convert(xml, profile).output, profile);
	t.assert.throws(() => inspect(svg('<g opacity="auto">' + square + '</g>')), Review);
});

await test('zero-width strokes contribute no translucent paint to the inspection report', (t: test.TestContext) => {
	const source = inspect(svg('<g stroke="red" stroke-opacity=".3" stroke-width="0">' + square + '</g>'));
	t.assert.deepStrictEqual(source.colors, ['#000000']);
	t.assert.deepStrictEqual(source.translucent, {});
});
