import test from 'node:test';
import {inspect, Review} from '../scripts/input.ts';
import {convert} from '../scripts/convert.ts';
import {loadProfile, validate} from '../scripts/profile.ts';
import {pixels} from '../scripts/compare.ts';

const p = loadProfile();
const svg = (
	defs: string,
	body = '<rect width="24" height="24" fill="url(#G)"/>',
) =>
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs>'
	+ defs
	+ '</defs>'
	+ body
	+ '</svg>';
const linear =
	'<linearGradient id="G"><stop stop-color="#f00"/><stop offset="100%" stop-color="#00f"/></linearGradient>';

await test('opaque linear gradient preserves preview pixels and exports one paint', (t: test.TestContext) => {
	const xml = svg(linear);
	const {output, before, report} = convert(xml, p);
	t.assert.deepStrictEqual(report.colors, ['url(#G)']);
	t.assert.deepStrictEqual(pixels(before, 48), pixels(xml, 48));
	t.assert.strictEqual(report.alphaDifference, 0);
	t.assert.doesNotMatch(output, /url|Gradient|stop|defs/u);
	validate(output, p);
});

await test('local gradient inheritance, stop styles, transforms and stroke survive preview', (t: test.TestContext) => {
	const xml = svg(
		'<style>.end{stop-color:rgb(0,0,255);stop-opacity:1}</style><linearGradient id="G" href="#ref" x2="24" gradientTransform="translate(1,0)"/><linearGradient id="ref" gradientUnits="userSpaceOnUse"><stop style="stop-color:red"/><stop class="end" offset="1"/></linearGradient>',
		'<rect x="1" y="1" width="22" height="22" fill="none" stroke-width="2" stroke="url(#G)"/>',
	);
	const {output, before} = convert(xml, p);
	t.assert.match(before, /gradientTransform="translate\(1,0\)"/u);
	t.assert.doesNotMatch(before, /href|#ref/u);
	t.assert.match(before, /stop-color="#0000ff"/u);
	t.assert.strictEqual(pixels(output, 24)[(((12 * 24) + 12) * 4) + 3], 0);
});

await test('radial gradients resolve xlink stops, and can be picked separately from matching solids', (t: test.TestContext) => {
	const xml = svg(
		linear + '<radialGradient id="b" xlink:href="#G"/>',
		'<path fill="#f00" d="M0 0H24V24H0Z"/><rect x="6" y="6" width="12" height="12" fill="url(\'#b\')"/>',
	);
	const {output, before, report} = convert(xml, p, {
		strategy: 'cutout',
		color: 'url(#b)',
	});
	t.assert.match(before, /<radialGradient/u);
	t.assert.deepStrictEqual(report.colors, ['#ff0000', 'url(#b)']);
	t.assert.strictEqual(pixels(output, 24)[(((12 * 24) + 12) * 4) + 3], 0);
	t.assert.strictEqual(pixels(output, 24)[3], 255);
});

await test('a gradient under a rounded border and matching clip keeps all four corners', (t: test.TestContext) => {
	const xml =
		'<svg viewBox="0 0 150 150" fill="none" xmlns="http://www.w3.org/2000/svg"><defs>'
		+ linear
		+ '<clipPath id="crop"><rect width="150" height="150" rx="32"/></clipPath></defs><g clip-path="url(#crop)"><rect width="150" height="150" rx="32" fill="#356"/><path fill="url(#G)" d="M0 110H150V150H0Z"/><rect x="2.5" y="2.5" width="145" height="145" rx="29.5" stroke="#356" stroke-width="5"/></g></svg>';
	for (const options of [
		{strategy: 'union'},
		{strategy: 'cutout', color: '#356'},
		{strategy: 'gap', gapMode: 'layered'},
		{strategy: 'gap', gapMode: 'centered'},
	]) {
		const {output, report} = convert(xml, p, options);
		validate(output, p);
		t.assert.doesNotMatch(output, /url|Gradient|clipPath|defs/u);
		if (options.strategy !== 'union') {
			continue;
		}

		t.assert.ok(report.alphaDifference < 0.001);
		const preview = pixels(output, 150);
		for (const x of [17, 132]) {
			for (const y of [5, 144]) {
				t.assert.ok(preview[(((y * 150) + x) * 4) + 3] > 240);
			}
		}
	}
});

await test('transparent, missing, external, recursive and active gradients need review', (t: test.TestContext) => {
	for (const defs of [
		'',
		linear.replace('<stop ', '<stop stop-opacity=".3" '),
		linear.replace('#f00', 'transparent'),
		linear.replace('<stop ', '<stop onclick="x" '),
		linear.replace('id="G"', 'id="G" href="#G"'),
		linear.replace('id="G"', 'id="G" href="https://example.org/g.svg#x"'),
		linear.replace('id="G"', 'id="G" gradientTransform="bad()"'),
	]) {
		t.assert.throws(() => inspect(svg(defs)), Review);
	}

	t.assert.throws(
		() =>
			inspect(
				svg(
					linear,
					'<rect width="10" height="10" fill="url(https://example.org/a.svg#G)"/>',
				),
			),
		Review,
	);
});

await test('gradient stops accept opaque alpha notation and flag actual transparency', (t: test.TestContext) => {
	for (const value of ['#f00f', '#ff0000ff', 'rgba(255,0,0,1)', 'rgb(255 0 0 / 100%)', 'rgb(255 0 0)']) {
		const xml = svg(linear.replace('#f00', () => value));
		t.assert.strictEqual(inspect(xml).gradients['url(#G)']?.stops[0].color, '#ff0000');
	}

	for (const value of ['#f008', '#ff000080', 'rgba(255,0,0,.5)', 'rgb(255 0 0 / 50%)']) {
		const xml = svg(linear.replace('#f00', () => value));
		t.assert.throws(() => inspect(xml), /Gradient #G has transparency/u);
	}
});
