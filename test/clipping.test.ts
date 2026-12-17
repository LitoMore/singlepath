import test from 'node:test';
import {readFileSync} from 'node:fs';
import {convert} from '../scripts/convert.ts';
import {inspect, Review} from '../scripts/input.ts';
import {loadProfile, validate} from '../scripts/profile.ts';
import {pixels, compare} from '../scripts/compare.ts';

const p = loadProfile();
const svg = (body: string) =>
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">'
	+ body
	+ '</svg>';
const square = '<rect width="24" height="24"/>';
const alpha = (xml: string, x: number, y: number) =>
	pixels(xml, 24)[(((y * 24) + x) * 4) + 3];
await test('ignores export metadata and unused defs without painting hidden assets', (t: test.TestContext) => {
	const xml =
		'<svg version="1.1" xml:space="preserve" baseProfile="tiny" x="0px" y="0px" width="24px" height="24px" style="enable-background:new 0 0 24 24"><metadata><entry/></metadata><defs><linearGradient id="unused"/><circle r="40" fill="#f00"/></defs><path style="fill:rgb(30, 60, 90)" d="M0 0h24v24H0Z"/></svg>';
	const {report, output, before} = convert(xml, p);
	t.assert.deepStrictEqual(report.colors, ['#1e3c5a']);
	t.assert.strictEqual(report.alphaDifference, 0);
	t.assert.ok(!before.includes('unused'));
	t.assert.doesNotMatch(output, /defs|style|version|metadata/u);
});
await test('recognizes a legacy SVG 1.1 export without allowing other DTDs or entities', (t: test.TestContext) => {
	const header =
		'<?xml version="1.0"?>\n<!-- Generator: Example -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN"\n "https://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';
	t.assert.strictEqual(
		convert(header + svg(square), p).report.alphaDifference,
		0,
	);
	for (const other of [
		header.replace('www.w3.org', 'example.org'),
		header.replace('dtd">', 'dtd" [<!ENTITY a "foo">]>'),
	]) {
		t.assert.throws(() => inspect(other + svg(square)), Review);
	}
});
await test('use resolves forward references, xlink, position, scale and presentation inheritance', (t: test.TestContext) => {
	const xml = svg(
		'<use href="#bar" x="1" transform="scale(2)" fill="#00f"/><use style="overflow:visible" xlink:href="#bar" x="14" y="10" fill="#00f"/><defs><g id="bar"><path d="M0 0H4V4H0Z"/></g></defs>',
	);
	const {output, report} = convert(xml, p);
	t.assert.deepStrictEqual(report.colors, ['#0000ff']);
	t.assert.deepStrictEqual(report.box, {
		x: 0,
		y: 1.5,
		w: 24,
		h: 21,
		cx: 12,
		cy: 12,
	});
	t.assert.strictEqual(alpha(output, 1, 2), 255);
	t.assert.strictEqual(alpha(output, 21, 20), 255);
	t.assert.strictEqual(alpha(output, 16, 15), 0);
});
await test('a class clip with transformed siblings uses their union and clips before fitting', (t: test.TestContext) => {
	const xml = svg(
		'<defs><style>.crop {clip-path: url("#bars"); fill: #456;}</style><clipPath id="bars" transform="translate(2 0)"><rect width="6" height="24"/><rect x="14" width="6" height="24"/></clipPath></defs><rect x="-30" y="-20" width="90" height="90" class="crop"/>',
	);
	const {output, report} = convert(xml, p);
	t.assert.deepStrictEqual(report.colors, ['#445566']);
	t.assert.strictEqual(report.box.w, 20);
	t.assert.strictEqual(alpha(output, 3, 5), 255);
	t.assert.strictEqual(alpha(output, 12, 5), 0);
	t.assert.strictEqual(alpha(output, 21, 5), 255);
});
await test('nested group clips intersect and evenodd clip-rule preserves holes', (t: test.TestContext) => {
	const xml = svg(
		'<defs><clipPath id="ring"><path clip-rule="evenodd" fill="none" d="M0 0H24V24H0ZM6 6H18V18H6Z"/></clipPath><clipPath id="sides"><rect x="2" width="20" height="24"/></clipPath></defs><g clip-path="url(#ring)"><g style="clip-path:url(#sides)">'
		+ square
		+ '</g></g>',
	);
	const {output} = convert(xml, p);
	t.assert.strictEqual(alpha(output, 1, 2), 0);
	t.assert.strictEqual(alpha(output, 4, 12), 255);
	t.assert.strictEqual(alpha(output, 12, 12), 0);
	t.assert.strictEqual(compare(xml, output).error, 0);
});
await test('objectBoundingBox uses the whole group before its transform', (t: test.TestContext) => {
	const xml = svg(
		'<defs><clipPath id="half" clipPathUnits="objectBoundingBox"><rect width="50%" height="1"/></clipPath></defs><g transform="translate(2 2)" clip-path="url(#half)"><rect width="10" height="20"/><rect x="10" width="10" height="20"/></g>',
	);
	const {report} = convert(xml, p);
	t.assert.deepStrictEqual(report.box, {
		x: 6,
		y: 0,
		w: 12,
		h: 24,
		cx: 12,
		cy: 12,
	});
});
await test('clip intersects outlined strokes, including artwork outside the viewport', (t: test.TestContext) => {
	const xml = svg(
		'<defs><clipPath id="window"><rect width="100%" height="100%"/></clipPath></defs><line x1="-12" x2="40" y1="12" y2="12" stroke="#123" stroke-width="4px" clip-path="url(#window)"/>',
	);
	const {report} = convert(xml, p);
	t.assert.strictEqual(report.box.w, 24);
	t.assert.strictEqual(report.box.h, 4);
});
await test('rotated clip and use produce one path for all treatments without a rim on the cutout', (t: test.TestContext) => {
	const xml = readFileSync('fixtures/clipped.svg', 'utf8');
	for (const options of [
		{strategy: 'union'},
		{strategy: 'cutout', color: '#38cddc'},
		{strategy: 'gap', gapMode: 'layered'},
	]) {
		const {output, report} = convert(xml, p, options);
		validate(output, p);
		t.assert.doesNotMatch(output, /clip|use|defs|version/u);
		t.assert.ok(report.optimizationDifference <= 0.005);
		if (options.strategy !== 'cutout') {
			continue;
		}

		t.assert.strictEqual(alpha(output, 12, 12), 0);
		t.assert.strictEqual(
			/ d="([^"]+)"/u.exec(output)?.[1].match(/m/giu)?.length,
			2,
		);
	}
});
await test('missing, recursive and external references stop before rendering', (t: test.TestContext) => {
	for (const body of [
		'<use href="#missing"/>',
		'<use href="https://example.org/test.svg#other"/>',
		'<defs><g id="r"><use href="#r"/></g></defs><use href="#r"/>',
		'<clipPath id="a" clip-path="url(#a)">'
		+ square
		+ '</clipPath><g clip-path="url(#a)">'
		+ square
		+ '</g>',
		'<g clip-path="url(file:///x.svg#a)">' + square + '</g>',
		'<g clip-path="url(#missing)">' + square + '</g>',
		'<defs><linearGradient id="g"/></defs><rect width="10" height="10" fill="url(#g)"/>',
	]) {
		t.assert.throws(() => inspect(svg(body)), Review);
	}

	t.assert.throws(
		() =>
			convert(
				svg(
					'<clipPath id="empty"><rect x="50" width="10" height="10"/></clipPath><g clip-path="url(#empty)">'
					+ square
					+ '</g>',
				),
				p,
			),
		Review,
	);
});
