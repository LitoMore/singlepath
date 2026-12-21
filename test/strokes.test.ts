import test from 'node:test';
import {
	convert,
	loadProfile,
	splitAreas,
	validate,
} from '../scripts/index.ts';
import {pixels} from '../scripts/compare.ts';

const profile = loadProfile('simple-icons');
function outline(body: string, width = 2) {
	const xml = `<svg viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
	return convert(xml, profile, {title: 'Test'});
}

await test('inherited currentColor renders in the independent reference', (t: test.TestContext) => {
	const {before, output, report} = outline('<path d="M3 12H21"/>');
	t.assert.match(before, /stroke="currentColor"/u);
	t.assert.ok(pixels(before).some(Boolean));
	t.assert.strictEqual(validate(output, profile).title, 'Test');
	t.assert.ok(report.alphaDifference <= 0.005);
});

await test('small curved pens and mixed subpaths keep holes after union', (t: test.TestContext) => {
	for (const width of [0.5, 1.5, 2]) {
		const {output, report} = outline(
			'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18"/>'
			+ '<path d="M12 3v18"/>',
			width,
		);
		const image = pixels(output, 24);
		for (const x of [7, 16]) {
			for (const y of [7, 16]) {
				t.assert.strictEqual(image[(((24 * y) + x) * 4) + 3], 0);
			}
		}

		t.assert.ok(image[(((24 * 12) + 12) * 4) + 3] > 0);
		t.assert.ok(report.alphaDifference <= 0.005);
	}
});

await test('crossing strokes in one SVG path are unioned', (t: test.TestContext) => {
	const {output} = outline('<path d="M2 12h20M12 2v20"/>');
	t.assert.strictEqual(output.split(' d="', 2)[1].match(/m/giu)?.length, 1);
});

await test('splitting keeps a hole with its outer contour and a nested island separate', (t: test.TestContext) => {
	const parts = splitAreas('M0 0H24V24H0ZM4 4V20H20V4Zm4 4h8v8H8Z');
	t.assert.strictEqual(parts.length, 2);
	t.assert.strictEqual(parts[0].match(/M/gu)?.length, 2);
	t.assert.strictEqual(splitAreas('M0 0V24H24V0Z').length, 1);
	t.assert.strictEqual(splitAreas('M0 0H24V24H0Z').length, 1);
});

await test('straight stroke segments have no implicit fill, but open shapes can enclose paint', (t: test.TestContext) => {
	const svg = (body: string) => '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">' + body + '</svg>';
	for (const body of ['<path d="M2 12H22"/>', '<path d="M2 12H22M12 2v20"/>', '<polyline points="2 12 22 12"/>']) {
		const {report} = convert(svg(body), profile, {title: 'Line'});
		t.assert.deepStrictEqual(report.colors, ['currentColor']);
		t.assert.ok(report.optimizationDifference <= 0.005);
	}

	for (const d of ['M2 2H22V12', 'M2 2Q4 20 22 12', 'M2 2H22M2 12H22V22']) {
		const {report} = convert(svg('<path d="' + d + '"/>'), profile, {title: 'Shape'});
		t.assert.deepStrictEqual(report.colors, ['#000000', 'currentColor']);
		t.assert.strictEqual(report.auto?.strategy, 'gap');
	}
});
