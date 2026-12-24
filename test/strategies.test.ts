import test from 'node:test';
import process from 'node:process';
import {spawnSync} from 'node:child_process';
import {
	mkdtempSync,
	readFileSync,
	writeFileSync,
	rmSync,
	existsSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PNG} from 'pngjs';
import type {candidates} from '../scripts/candidates.ts';
import {convert} from '../scripts/convert.ts';
import {loadProfile, validate} from '../scripts/profile.ts';
import {alphaDifference} from '../scripts/alpha.ts';
import {pixels} from '../scripts/compare.ts';
import {Review, validPath} from '../scripts/input.ts';
import {sampleContour} from '../scripts/winding.ts';
import type {Source} from '../scripts/types.ts';

const p = loadProfile();
const fixture = readFileSync('fixtures/inset.svg', 'utf8');
const svg = (body: string) => '<svg viewBox="0 0 24 24">' + body + '</svg>';
const base = '<rect width="24" height="24" fill="blue"/>';
const alpha = (out: string, x: number, y: number) =>
	pixels(out, 240)[(((Math.floor(y * 10) * 240) + Math.floor(x * 10)) * 4) + 3];
const cli = (...args: string[]) =>
	spawnSync(process.execPath, ['scripts/singlepath.ts', ...args], {
		encoding: 'utf8',
	});
const temporary = (t: test.TestContext) => {
	const dir = mkdtempSync(join(tmpdir(), 'singlepath-options-'));
	t.after(() => {
		rmSync(dir, {recursive: true, force: true});
	});
	return dir;
};

await test('three distinct designs for a foreground sharing an outer edge', (t: test.TestContext) => {
	const union = convert(fixture, p, {strategy: 'union'});
	const cutout = convert(fixture, p, {strategy: 'cutout', color: '#EA0'});
	const gap = convert(fixture, p, {strategy: 'gap'});
	t.assert.strictEqual(
		union.output,
		convert(fixture, p, {monochrome: true}).output,
	);
	t.assert.strictEqual(gap.report.gap, 0.5);
	for (const item of [union, cutout, gap]) {
		validate(item.output, p);
		t.assert.ok(item.report.optimizationDifference <= 0.005);
		t.assert.strictEqual(alpha(item.output, 1, 1), 255);
	}

	t.assert.strictEqual(alpha(union.output, 6, 2), 255);
	t.assert.strictEqual(alpha(cutout.output, 12, 2), 0);
	t.assert.strictEqual(alpha(gap.output, 12, 2), 255);
	t.assert.strictEqual(alpha(gap.output, 6, 2), 0);
	t.assert.ok(cutout.report.alphaDifference > 0.1);
	t.assert.ok(gap.report.alphaDifference > 0.005);
});

await test('cutout honors layer order, transformed strokes and later repainting', (t: test.TestContext) => {
	const xml = svg(
		base
		+ '<g transform="translate(4 0)"><path d="M0 12H16" stroke="white" stroke-width="4"/></g><rect x="10" y="10" width="4" height="4" fill="blue"/>',
	);
	const {output} = convert(xml, p, {strategy: 'cutout', color: '#fff'});
	t.assert.strictEqual(alpha(output, 6, 12), 0);
	t.assert.strictEqual(alpha(output, 12, 12), 255);
	t.assert.strictEqual(alpha(output, 2, 12), 255);
	t.assert.strictEqual(alpha(output, 6, 9), 255);
});

await test('cutout combines a gradient with a solid and preserves later overpainting', (t: test.TestContext) => {
	const xml = svg(
		'<defs><linearGradient id="page"><stop stop-color="#eee"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>'
		+ base
		+ '<rect x="2" y="2" width="14" height="16" fill="white"/><rect x="8" y="8" width="14" height="14" fill="url(#page)"/><path d="M10 10h4v4h-4z" fill="blue"/>',
	);
	const {output, report} = convert(xml, p, {
		strategy: 'cutout',
		color: ['#fff', 'url(#page)', 'white'],
	});
	validate(output, p);
	t.assert.deepStrictEqual(report.color, ['#ffffff', 'url(#page)']);
	t.assert.strictEqual(alpha(output, 4, 4), 0);
	t.assert.strictEqual(alpha(output, 9, 9), 0);
	t.assert.strictEqual(alpha(output, 19, 19), 0);
	t.assert.strictEqual(alpha(output, 12, 12), 255);
	t.assert.strictEqual(alpha(output, 1, 1), 255);
	t.assert.strictEqual(
		output,
		convert(xml, p, {strategy: 'cutout', color: ['url(#page)', 'white']})
			.output,
	);
});

await test('cutout rejects empty, unknown, hidden and exhaustive paint sets', (t: test.TestContext) => {
	const xml = svg(
		'<rect width="4" height="4" fill="red"/>'
		+ base
		+ '<rect width="12" height="12" fill="#fff"/>',
	);
	for (const color of [
		[],
		['#fff', 'green'],
		['#fff', 'red'],
		['#fff', 'blue'],
	]) {
		t.assert.throws(() => convert(xml, p, {strategy: 'cutout', color}), Review);
	}
});

await test('convert and candidates accept repeated --color flags', (t: test.TestContext) => {
	const source = 'fixtures/layers.svg';
	const flags = ['--color', '#7439F8', '--color', '#315bff'];
	const direct = cli('convert', source, '--strategy', 'cutout', ...flags);
	t.assert.strictEqual(direct.status, 0, direct.stderr);
	t.assert.deepStrictEqual(
		(JSON.parse(direct.stderr) as ReturnType<typeof convert>['report']).color,
		['#7439f8', '#315bff'],
	);
	const dir = join(temporary(t), 'review');
	const group = cli('candidates', source, ...flags, '-o', dir);
	t.assert.strictEqual(group.status, 0, group.stderr);
	t.assert.strictEqual(
		readFileSync(join(dir, 'cutout.svg'), 'utf8'),
		direct.stdout,
	);
});

await test('suggestion keeps a late outer stroke and selects enclosed solid and gradient paints', (t: test.TestContext) => {
	const xml = svg(
		'<defs><linearGradient id="g"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient><clipPath id="crop"><rect width="24" height="24"/></clipPath></defs>'
		+ '<g clip-path="url(#crop)">'
		+ base
		+ '<circle fill="#111" cx="7" cy="7" r="3"/><path fill="url(#g)" d="M0 16H24V24H0Z"/><rect x="1" y="1" width="22" height="22" fill="none" stroke="blue" stroke-width="2"/></g>',
	);
	const proposed = convert(xml, p, {strategy: 'cutout', suggestCutout: true});
	t.assert.deepStrictEqual(proposed.report.color, ['#111111', 'url(#g)']);
	for (const [x, y, expected] of [
		[1, 12, 255],
		[7, 7, 0],
		[12, 18, 0],
		[12, 23, 255],
	]) {
		t.assert.strictEqual(alpha(proposed.output, x, y), expected);
	}

	const manual = convert(xml, p, {
		strategy: 'cutout',
		suggestCutout: true,
		color: 'blue',
	});
	t.assert.strictEqual(manual.report.color, '#0000ff');
	t.assert.notStrictEqual(proposed.output, manual.output);
});
await test('a near-white edge gradient joins an enclosed mark on a contrasting body', (t: test.TestContext) => {
	const xml = svg(
		'<defs><linearGradient id="page"><stop stop-color="#e8eff4"/><stop offset="1" stop-color="#edf4fb"/></linearGradient></defs>'
		+ '<rect width="24" height="24" fill="#34a7ff"/><circle cx="16" cy="13" r="4" fill="#f3faff"/><path d="M0 19H9L12 22L15 19H24V24H0Z" fill="url(#page)"/>',
	);
	const options = {strategy: 'cutout', suggestCutout: true};
	const {report, output} = convert(xml, p, options);
	t.assert.deepStrictEqual(report.color, ['#f3faff', 'url(#page)']);
	t.assert.strictEqual(alpha(output, 16, 14), 0);
	t.assert.strictEqual(alpha(output, 1, 21), 0);
	t.assert.strictEqual(alpha(output, 12, 21), 255);
	t.assert.strictEqual(
		convert(xml, p, {...options, color: '#f3faff'}).report.color,
		'#f3faff',
	);
	t.assert.strictEqual(
		convert(xml.replace('#e8eff4', '#112233'), p, options).report.color,
		'#f3faff',
	);
});
await test('shade matching works for dark marks and protects detached or low contrast edge paints', (t: test.TestContext) => {
	const suggest = (
		outer: string,
		inner: string,
		edge: string,
		bodyWidth = 24,
	) => {
		const xml = svg(
			'<rect width="'
			+ bodyWidth
			+ '" height="24" fill="'
			+ outer
			+ '"/><circle cx="8" cy="8" r="3" fill="'
			+ inner
			+ '"/><rect x="20" y="7" width="4" height="10" fill="'
			+ edge
			+ '"/>',
		);
		return convert(xml, p, {strategy: 'cutout', suggestCutout: true}).report
			.color;
	};

	t.assert.deepStrictEqual(suggest('#ffffff', '#111111', '#171717'), [
		'#111111',
		'#171717',
	]);
	t.assert.strictEqual(suggest('#ffffff', '#111111', '#171717', 18), '#111111');
	t.assert.strictEqual(suggest('#ffffff', '#f3faff', '#edf4fb'), '#f3faff');
	t.assert.strictEqual(
		suggest('#ffffff', '#111111', 'currentColor'),
		'#111111',
	);
	t.assert.strictEqual(suggest('#34a7ff', '#f3faff', '#ee4400'), '#f3faff');
});
await test('automatic cutout keeps shared exterior paint and ignores enclosed transparent holes', (t: test.TestContext) => {
	const xml = svg(
		'<path fill="white" fill-rule="evenodd" d="M0 0H24V24H0Z M8 8H16V16H8Z"/>'
		+ '<path fill="red" fill-rule="evenodd" d="M5 5H19V19H5Z M8 8H16V16H8Z"/>'
		+ '<rect x="20" y="20" width="2" height="2" fill="white"/>',
	);
	const {report, output} = convert(xml, p, {
		strategy: 'cutout',
		suggestCutout: true,
	});
	t.assert.strictEqual(report.color, '#ff0000');
	t.assert.strictEqual(alpha(output, 6, 6), 0);
	t.assert.strictEqual(alpha(output, 23, 23), 255);
});
await test('outer edge fallback protects the dominant outline even when it is painted last', (t: test.TestContext) => {
	const xml = svg(
		'<rect width="24" height="24" fill="red"/><path fill="blue" d="M0 0H9V6H15V0H24V24H0Z"/>',
	);
	const {report} = convert(xml, p, {strategy: 'cutout', suggestCutout: true});
	t.assert.strictEqual(report.color, '#ff0000');
});
await test('candidate suggestions follow visible edges on rotated artwork and ignore a hidden paint', (t: test.TestContext) => {
	const dir = temporary(t);
	const src = join(dir, 'rotated.svg');
	writeFileSync(
		src,
		svg(
			'<g transform="translate(12 12) rotate(45)"><rect width="4" height="4" fill="red"/><rect x="-8" y="-8" width="16" height="16" fill="white"/><rect x="-5" y="-5" width="10" height="10" fill="blue"/><circle r="1" fill="white"/></g>',
		),
	);
	const result = cli('candidates', src, '-o', join(dir, 'out'));
	t.assert.strictEqual(result.status, 0, result.stderr);
	t.assert.strictEqual(
		(
			JSON.parse(result.stdout) as ReturnType<typeof candidates>
		).candidates.find(c => c.strategy === 'cutout')?.color,
		'#0000ff',
	);
});

await test('cutout refits remaining geometry and preserves evenodd holes', (t: test.TestContext) => {
	const xml = svg(
		base
		+ '<path fill="red" fill-rule="evenodd" d="M4 4H20V20H4ZM8 8H16V16H8Z"/>',
	);
	const {output} = convert(xml, p, {strategy: 'cutout', color: 'blue'});
	t.assert.strictEqual(alpha(output, 1, 1), 255);
	t.assert.strictEqual(alpha(output, 12, 12), 0);
	t.assert.strictEqual(validate(output, p).box.w, 24);
});

await test('gaps between concentric circles have a constant width around the entire ring', (t: test.TestContext) => {
	const xml = svg('<circle cx="12" cy="12" r="11"/><circle cx="12" cy="12" r="7" fill="white"/><circle cx="12" cy="12" r="3.5"/>');
	const profile = loadProfile('simple-icons');
	const outer = profile.size / 2;
	const middle = 7 * outer / 11;
	const inner = middle / 2;
	for (const gapMode of ['layered', 'centered']) {
		for (const gap of [0.1, 0.3, 0.6]) {
			const {output} = convert(xml, profile, {
				title: 'Target', strategy: 'gap', gapMode, gap,
			});
			const inset = gapMode === 'centered' ? gap / 2 : 0;
			const expected = [outer, middle + gap - inset, middle - inset, inner + gap - inset, inner - inset];
			const d = / d="([^"]+)"/u.exec(output)![1];
			const contours = validPath(d).abs().unshort().unarc().toString().match(/M[^M]+/gu) ?? [];
			t.assert.strictEqual(contours.length, expected.length);
			for (const [index, contour] of contours.entries()) {
				const errors = sampleContour(contour).map(([x, y]) => Math.abs(Math.hypot(x - outer, y - outer) - expected[index]));
				t.assert.ok(Math.max(...errors) < 0.002, gapMode + ' gap ' + gap + ' at radius ' + expected[index]);
			}
		}
	}
});

await test('gap width uses target units and skips boundaries inside one color', (t: test.TestContext) => {
	const xml = svg(
		'<rect width="6" height="24" fill="red"/><rect x="6" width="6" height="24" fill="#f00"/><rect x="12" width="12" height="24" fill="blue"/>',
	);
	const {output} = convert(xml, {...p, size: 48}, {strategy: 'gap', gap: 2});
	const data = pixels(output, 48);
	const row = Array.from({length: 48}, (_, x) => data[(((24 * 48) + x) * 4) + 3]);
	t.assert.deepStrictEqual(
		row.flatMap((opacity, i) => (opacity === 0 ? [i] : [])),
		[23, 24],
	);
	t.assert.strictEqual(row[12], 255);
});
await test('layered keeps the foreground intact and puts the entire gap on the painted side below it', (t: test.TestContext) => {
	const left = '<rect width="12" height="24" fill="red"/>';
	const right = '<rect x="12" width="12" height="24" fill="blue"/>';
	function transparent(source: string, gapMode?: string) {
		const {output} = convert(
			svg(source),
			{...p, size: 48},
			{strategy: 'gap', gap: 2, gapMode},
		);
		const row = pixels(output, 48);
		return Array.from({length: 48}, (_, i) => i).filter(
			x => row[(((24 * 48) + x) * 4) + 3] === 0,
		);
	}

	t.assert.deepStrictEqual(transparent(left + right, 'layered'), [22, 23]);
	t.assert.deepStrictEqual(transparent(right + left, 'layered'), [24, 25]);
	t.assert.deepStrictEqual(transparent(left + right, 'centered'), [23, 24]);
	t.assert.deepStrictEqual(transparent(right + left, undefined), [23, 24]);
});

await test('layered preserves the lower edges of the top and middle diamonds in the web sample', (t: test.TestContext) => {
	const layers = readFileSync('fixtures/layers.svg', 'utf8');
	const {output} = convert(layers, p, {
		strategy: 'gap',
		gapMode: 'layered',
		gap: 1,
	});
	const centered = convert(layers, p, {strategy: 'gap', gap: 1});
	for (const y of [14.1, 18.5]) {
		t.assert.strictEqual(alpha(output, 12, y - 0.2), 255);
		t.assert.strictEqual(alpha(centered.output, 12, y - 0.2), 0);
		t.assert.strictEqual(alpha(output, 12, y + 0.7), 0);
		t.assert.strictEqual(alpha(output, 12, y + 1.3), 255);
	}
});

await test('layered keeps identical colors on opposite sides of the middle layer in paint order', (t: test.TestContext) => {
	const xml = svg(
		base
		+ '<rect x="4" y="4" width="16" height="16" fill="red"/><rect x="8" y="8" width="8" height="8" fill="blue"/>',
	);
	const {output} = convert(xml, p, {
		strategy: 'gap',
		gapMode: 'layered',
		gap: 1,
	});
	for (const x of [3.2, 7.2, 16.8, 20.8]) {
		t.assert.strictEqual(alpha(output, x, 12), 0);
	}

	for (const x of [2.8, 4.2, 6.8, 8.2, 15.8, 17.2, 19.8, 21.2]) {
		t.assert.strictEqual(alpha(output, x, 12), 255);
	}
});

await test('ambiguous and impossible choices do not silently fall back to union', (t: test.TestContext) => {
	for (const options of [
		{color: 'red'},
		{gapMode: 'centered'},
		{strategy: 'cutout'},
		{strategy: 'cutout', color: '#123'},
		{strategy: 'gap', gap: 0},
		{strategy: 'gap', gap: 'foo'},
		{strategy: 'gap', gapMode: 'other'},
		{strategy: 'union', gapMode: 'layered'},
		{strategy: 'bad'},
		{strategy: 'gap', monochrome: true},
		{strategy: 'union', color: 'red'},
	]) {
		t.assert.throws(() => convert(fixture, p, options), Error);
	}

	t.assert.throws(
		() =>
			convert(svg(base + '<rect width="24" height="24" fill="red"/>'), p, {
				strategy: 'gap',
			}),
		Review,
	);
	t.assert.throws(
		() =>
			convert(
				svg(base + '<rect x="5" y="5" width=".1" height="14" fill="red"/>'),
				p,
				{strategy: 'gap'},
			),
		/smaller/u,
	);
});

await test('CLI produces a labeled sheet, all SVGs, difference images and JSON in a new directory', (t: test.TestContext) => {
	const dir = join(temporary(t), 'review');
	const args = [
		'candidates',
		'fixtures/inset.svg',
		'-o',
		dir,
		'--profile',
		'simple-icons',
		'--title',
		'Shield',
		'--gap',
		'0.75',
		'--gap-mode',
		'layered',
	];
	const run = cli(...args);
	t.assert.strictEqual(run.status, 0, run.stderr);
	const report = JSON.parse(
		readFileSync(join(dir, 'report.json'), 'utf8'),
	) as ReturnType<typeof candidates>;
	t.assert.deepStrictEqual(report, JSON.parse(run.stdout));
	t.assert.strictEqual(report.reviewRequired, true);
	t.assert.strictEqual(report.candidates[1].color, '#eeaa00');
	t.assert.strictEqual(report.candidates[2].gap, 0.75);
	t.assert.strictEqual(report.candidates[2].gapMode, 'layered');
	for (const name of ['union', 'cutout', 'gap']) {
		const output = readFileSync(join(dir, name + '.svg'), 'utf8');
		t.assert.strictEqual(
			validate(output, loadProfile('simple-icons')).title,
			'Shield',
		);
		t.assert.strictEqual(
			PNG.sync.read(readFileSync(join(dir, name + '.png'))).width,
			1536,
		);
	}

	t.assert.strictEqual(
		PNG.sync.read(readFileSync(join(dir, 'comparison.png'))).width,
		1280,
	);
	t.assert.strictEqual(cli(...args).status, 1);
	const direct = cli(
		'convert',
		'fixtures/inset.svg',
		'--strategy',
		'cutout',
		'--color',
		'#345',
	);
	t.assert.strictEqual(direct.status, 0, direct.stderr);
	t.assert.strictEqual(
		(JSON.parse(direct.stderr) as ReturnType<typeof convert>['report']).color,
		'#334455',
	);
	validate(direct.stdout, p);
});

await test('when no colors touch, candidates reports the skipped gap and keeps usable drafts', (t: test.TestContext) => {
	const dir = temporary(t);
	const src = join(dir, 'source.svg');
	const out = join(dir, 'review');
	writeFileSync(
		src,
		svg(
			'<rect width="8" height="24" fill="blue"/><rect x="16" width="8" height="24" fill="red"/>',
		),
	);
	const run = cli('candidates', src, '-o', out);
	t.assert.strictEqual(run.status, 2, run.stderr);
	const report = JSON.parse(run.stdout) as ReturnType<typeof candidates>;
	t.assert.strictEqual(report.skipped[0].strategy, 'gap');
	t.assert.ok(existsSync(join(out, 'cutout.svg')));
	t.assert.ok(!existsSync(join(out, 'gap.svg')));
});

await test('CLI reuses the inspected opacity key to cut out the duotone camera fill', (t: test.TestContext) => {
	const file = 'fixtures/duotone.svg';
	const inspection = cli('inspect', file);
	t.assert.strictEqual(inspection.status, 2);
	const {colors, translucent} = JSON.parse(inspection.stdout) as Pick<Source, 'colors' | 'translucent'>;
	t.assert.deepStrictEqual(colors, ['currentColor@0.2', 'currentColor']);
	t.assert.strictEqual(translucent[colors[0]]?.opacity, 0.2);
	const run = cli('convert', file, '--strategy', 'cutout', '--color', colors[0]);
	t.assert.strictEqual(run.status, 0, run.stderr);
	t.assert.strictEqual(validate(run.stdout, p).title, 'Camera');
	const report = JSON.parse(run.stderr) as ReturnType<typeof convert>['report'];
	t.assert.strictEqual(report.color, colors[0]);
	t.assert.ok(report.alphaDifference > 0.1);
	t.assert.ok(report.optimizationDifference <= 0.005);
});

await test('auto selects a validated treatment and reports the choice without changing manual conversion', (t: test.TestContext) => {
	for (const [name, strategy, gapMode] of [
		['cells', 'union', undefined],
		['duotone', 'cutout', undefined],
		['two-colors', 'cutout', undefined],
		['layers', 'gap', 'layered'],
	] as const) {
		const input = readFileSync('fixtures/' + name + '.svg', 'utf8');
		const {output, report} = convert(input, p);
		const explicit = convert(input, p, {strategy: 'auto'});
		t.assert.strictEqual(output, explicit.output);
		t.assert.deepStrictEqual(report, explicit.report);
		t.assert.strictEqual(report.strategy, strategy);
		t.assert.strictEqual(report.gapMode, gapMode);
		t.assert.strictEqual(report.auto?.strategy, strategy);
		t.assert.ok(report.auto?.reason);
		const manual = convert(input, p, {strategy, gapMode, color: report.color});
		t.assert.strictEqual(output, manual.output);
		t.assert.strictEqual(manual.report.auto, undefined);
	}
});

await test('auto distinguishes neighbors, near-identical shades and isolated dots inside a hole', (t: test.TestContext) => {
	const adjacent = svg('<path fill="#123456" d="M0 0H12V24H0Z"/><path fill="#aa3322" d="M12 0H24V24H12Z"/>');
	const options = {strategy: 'auto'};
	const {report} = convert(adjacent, p, options);
	t.assert.strictEqual(report.strategy, 'gap');
	t.assert.strictEqual(report.gapMode, 'centered');
	t.assert.strictEqual(convert(adjacent.replace('#aa3322', '#123457'), p, options).report.strategy, 'union');
	const frame = '<path fill="#123456" d="M0 0H24V24H0ZM4 4V20H20V4Z"/>';
	const dot = '<circle cx="12" cy="12" r="2" fill="white"/>';
	const isolated = convert(svg(frame + dot), p, options);
	t.assert.strictEqual(isolated.report.strategy, 'union');
	t.assert.strictEqual(alpha(isolated.output, 12, 12), 255);
	const shared = convert(svg(frame + dot + '<circle cx="12" cy="2" r="1" fill="white"/>'), p, options);
	t.assert.strictEqual(shared.report.strategy, 'gap');
	t.assert.strictEqual(alpha(shared.output, 12, 12), 255);
});

await test('CLI auto reports its chosen treatment and rejects conflicting overrides', (t: test.TestContext) => {
	const result = cli('convert', 'fixtures/layers.svg', '--strategy', 'auto');
	t.assert.strictEqual(result.status, 0);
	const {strategy, gapMode, auto} = JSON.parse(result.stderr) as ReturnType<typeof convert>['report'];
	t.assert.strictEqual(strategy, 'gap');
	t.assert.strictEqual(gapMode, 'layered');
	t.assert.ok((auto?.scores['gap-layered'] ?? 0) > 0);
	validate(result.stdout, p);
	t.assert.throws(() => convert(fixture, p, {strategy: 'auto', monochrome: true}), /alias/u);
	for (const options of [{gapMode: 'centered'}, {color: 'red'}]) {
		t.assert.throws(() => convert(fixture, p, {...options, strategy: 'auto'}), /Auto chooses/u);
	}
});

await test('Mixed separates the flames and cuts out the rocket window at icon sizes', (t: test.TestContext) => {
	const xml = readFileSync('fixtures/launch.svg', 'utf8');
	const {output, report} = convert(xml, p);
	t.assert.strictEqual(report.auto?.strategy, 'mixed');
	t.assert.strictEqual(report.strategy, 'mixed');
	t.assert.strictEqual(output, convert(xml, p, {strategy: 'mixed'}).output);
	t.assert.strictEqual(validate(output, p).title, 'Launch');
	t.assert.deepStrictEqual(report.regions, [
		{
			box: {
				x: 1, y: 1, w: 46, h: 46,
			},
			paints: ['#59dfff', '#315bff'], strategy: 'cutout', color: ['#59dfff'],
		},
		{
			box: {
				x: 1, y: 25, w: 22, h: 22,
			},
			paints: ['#ffb600', '#ff502e'], strategy: 'gap', gapMode: 'layered',
		},
	]);
	const gap = convert(xml, p, {strategy: 'gap', gapMode: 'layered'});
	const cutout = convert(xml, p, {strategy: 'cutout', color: '#59dfff'});
	for (const width of [16, 24, 512]) {
		const actual = pixels(output, width);
		const flames = pixels(gap.output, width);
		const rocket = pixels(cutout.output, width);
		const expected = Uint8Array.from(rocket);
		// Only the lower-left quadrant contains the two flames.
		for (let y = width / 2; y < width; y++) {
			const start = y * width * 4;
			expected.set(flames.subarray(start, start + (2 * width)), start);
		}

		// Rasterizing the combined curves can change edge antialiasing.
		const error = alphaDifference(actual, expected, width);
		t.assert.ok(error < (width === 512 ? 0.005 : 0.01));
		t.assert.ok(error < alphaDifference(actual, flames, width));
		t.assert.ok(error < alphaDifference(actual, rocket, width));
	}
});

await test('the Mixed lessons open the same details as their Cutout stage', (t: test.TestContext) => {
	for (const name of ['ladybug', 'mushroom', 'gamepad', 'camera', 'fox']) {
		const xml = readFileSync('fixtures/' + name + '.svg', 'utf8');
		const {report, output} = convert(xml, p);
		validate(output, p);
		t.assert.strictEqual(report.auto?.strategy, 'mixed', name);
		t.assert.strictEqual(report.regions?.length, 1, name);
		const {color} = convert(xml, p, {strategy: 'cutout', suggestCutout: true}).report;
		const region = report.regions?.[0];
		if (region?.strategy !== 'mixed') {
			throw new Error('Expected one mixed region in ' + name);
		}

		t.assert.strictEqual(region.gapMode, 'layered', name);
		t.assert.deepStrictEqual(new Set(region.color), new Set([color].flat()), name);
	}
});

await test('Mixed opens eyes and whiskers inside one face and keeps highlights isolated from gaps', (t: test.TestContext) => {
	const xml = readFileSync('fixtures/fox.svg', 'utf8');
	const {output, report} = convert(xml, p);
	t.assert.strictEqual(report.auto?.strategy, 'mixed');
	t.assert.strictEqual(report.regions?.length, 1);
	t.assert.partialDeepStrictEqual(report.regions?.[0], {
		strategy: 'mixed', color: ['#381424'], gapMode: 'layered',
	});
	t.assert.strictEqual(output, convert(xml, p, {strategy: 'mixed'}).output);
	const wide = convert(xml, p, {strategy: 'mixed', gap: 3}).output;
	for (const result of [output, wide]) {
		validate(result, p);
		// Each solid highlight has transparent space above and below it.
		for (const x of [8.3, 16.8]) {
			t.assert.strictEqual(alpha(result, x, 14), 0);
			t.assert.strictEqual(alpha(result, x, 14.9), 255);
			t.assert.strictEqual(alpha(result, x, 16), 0);
			t.assert.strictEqual(alpha(result, x, 18.6), 255);
		}

		for (const x of [5.5, 18.5]) {
			t.assert.strictEqual(alpha(result, x, 7), 0);
			t.assert.strictEqual(alpha(result, x, 18.7), 0);
			t.assert.strictEqual(alpha(result, x, 19.3), 255);
			t.assert.strictEqual(alpha(result, x, 19.8), 0);
		}

		t.assert.strictEqual(alpha(result, 12, 18), 0);
		t.assert.strictEqual(alpha(result, 12, 20), 255);
		t.assert.strictEqual(alpha(result, 12, 20.8), 0);
	}

	t.assert.strictEqual(alpha(output, 12, 15), 255);
	t.assert.strictEqual(alpha(wide, 12, 15), 0);
});

await test('Mixed ignores cutout overlap for placement and protects adjacent interior paints', (t: test.TestContext) => {
	const peers = '<path fill="blue" d="M0 0H12V24H0Z"/><path fill="red" d="M12 0H24V24H12Z"/>';
	const mark = '<rect x="2" y="4" width="5" height="8" fill="white"/>';
	const {report, output} = convert(svg(peers + mark), p, {strategy: 'mixed', gap: 2});
	t.assert.partialDeepStrictEqual(report.regions?.[0], {strategy: 'mixed', color: ['#ffffff'], gapMode: 'centered'});
	for (const x of [4, 11.5, 12.5]) {
		t.assert.strictEqual(alpha(output, x, 8), 0);
	}

	const touching = '<rect x="7" y="4" width="3" height="8" fill="green"/>';
	t.assert.throws(() => convert(svg(peers + mark + touching), p, {strategy: 'mixed'}), Review);
});

await test('a shared compound path can be cut out in one region and separated in another', (t: test.TestContext) => {
	const xml = svg('<path fill="blue" d="M0 6H5V18H0ZM12 6H24V18H12Z"/>'
		+ '<path fill="red" d="M5 6H10V18H5ZM16 10H20V14H16Z"/>'
		+ '<rect fill="red" x="11" width="2" height="2"/>');
	const {output, report} = convert(xml, p, {strategy: 'mixed', gap: 2});
	t.assert.deepStrictEqual(report.regions?.map(region => region.strategy), ['cutout', 'gap', 'union']);
	t.assert.strictEqual(report.gap, 2);
	// The original artwork fits with a vertical translation of three units.
	for (const x of [3.5, 6.5, 9, 15, 21]) {
		t.assert.strictEqual(alpha(output, x, 15), 255);
	}

	for (const x of [4.5, 5.5, 18]) {
		t.assert.strictEqual(alpha(output, x, 15), 0);
	}

	t.assert.strictEqual(alpha(output, 12, 4), 255);
});

await test('Mixed chooses gap placement locally and preserves holes with detached islands', (t: test.TestContext) => {
	const xml = svg('<path fill="#257" d="M0 0H24V24H0ZM2 2V22H22V2Z"/>'
		+ '<path fill="#357" d="M4 5H11V10H4ZM4 13H9V18H4Z"/>'
		+ '<path fill="#fb0" d="M9 5H18V10H9ZM9 13H18V18H9Z"/>');
	const {output, report} = convert(xml, p, {strategy: 'mixed', gap: 2});
	const modes = report.regions?.map(region => region.strategy === 'gap' ? region.gapMode : region.strategy);
	t.assert.deepStrictEqual(modes, ['union', 'layered', 'centered']);
	t.assert.strictEqual(alpha(output, 1, 1), 255);
	t.assert.strictEqual(alpha(output, 3, 3), 0);
	t.assert.strictEqual(alpha(output, 9.5, 7), 255);
	t.assert.strictEqual(alpha(output, 9.5, 15), 0);
	t.assert.strictEqual(alpha(output, 7.5, 7), 0);
	t.assert.strictEqual(alpha(output, 7.5, 15), 255);
});

await test('Mixed is optional for uniform artwork and rejects global paint or placement overrides', (t: test.TestContext) => {
	const xml = readFileSync('fixtures/launch.svg', 'utf8');
	t.assert.throws(() => convert(fixture, p, {strategy: 'mixed'}), Review);
	t.assert.throws(() => convert(xml, p, {strategy: 'mixed', color: 'red'}), /--color/u);
	t.assert.throws(() => convert(xml, p, {strategy: 'mixed', gapMode: 'layered'}), /--gap-mode/u);
	t.assert.throws(() => convert(xml, p, {strategy: 'mixed', gap: 0}), /positive/u);
	t.assert.strictEqual(convert(fixture, p).report.auto?.scores.mixed, undefined);
});

await test('CLI includes Mixed in applicable candidate sheets and reproduces the draft', (t: test.TestContext) => {
	const file = 'fixtures/launch.svg';
	const out = join(temporary(t), 'designs');
	const run = cli('candidates', file, '--gap', '0.75', '-o', out);
	t.assert.strictEqual(run.status, 0, run.stderr);
	const report = JSON.parse(run.stdout) as ReturnType<typeof candidates>;
	t.assert.deepStrictEqual(report.candidates.map(item => item.strategy), ['mixed', 'union', 'cutout', 'gap']);
	t.assert.strictEqual(report.candidates[0].regions?.length, 2);
	t.assert.deepStrictEqual(report.skipped, []);
	const direct = cli('convert', file, '--strategy', 'mixed', '--gap', '0.75');
	t.assert.strictEqual(direct.status, 0, direct.stderr);
	t.assert.strictEqual(direct.stdout, readFileSync(join(out, 'mixed.svg'), 'utf8'));
	t.assert.ok(existsSync(join(out, 'mixed.png')));
});
