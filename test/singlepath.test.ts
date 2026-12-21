import test from 'node:test';
import process from 'node:process';
import {spawnSync} from 'node:child_process';
import {
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
	existsSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PNG} from 'pngjs';
import {
	convert,
	inspect,
	Review,
	loadProfile,
	validate,
} from '../scripts/index.ts';
import {serialize} from '../scripts/profile.ts';
import {compare, pixels} from '../scripts/compare.ts';

const generic = loadProfile();
const simple = loadProfile('simple-icons');
const fixture = (name: string) =>
	readFileSync(
		new URL('../fixtures/' + name + '.svg', import.meta.url),
		'utf8',
	);
const svg = (body: string) => '<svg viewBox="0 0 24 24">' + body + '</svg>';
const alpha = (xml: string, x: number, y: number) =>
	pixels(xml, 24)[(((24 * y) + x) * 4) + 3];
const cli = (...args: string[]) =>
	spawnSync(process.execPath, ['scripts/singlepath.ts', ...args], {
		encoding: 'utf8',
	});

await test('overlaps stay filled even with opposite winding', (t: test.TestContext) => {
	const {output, report} = convert(fixture('overlap'), generic);
	t.assert.strictEqual(alpha(output, 12, 12), 255);
	t.assert.strictEqual(report.box.h, 16);
	t.assert.strictEqual((output.match(/<path/gu) ?? []).length, 1);
	t.assert.strictEqual(validate(output, generic).box.cy, 12);
});
await test('evenodd hole survives union with a separate island', (t: test.TestContext) => {
	const {output, report} = convert(fixture('ring'), simple);
	t.assert.strictEqual(alpha(output, 2, 12), 255);
	t.assert.strictEqual(alpha(output, 6, 12), 0);
	t.assert.strictEqual(alpha(output, 12, 12), 255);
	t.assert.ok(report.alphaDifference <= 0.005);
	t.assert.ok(!output.includes('fill-rule'));
	t.assert.strictEqual(validate(output, simple).title, 'Ring');
});
await test('outlining before nested transforms preserves the scaled pen', (t: test.TestContext) => {
	const xml = svg(
		'<g transform="translate(2 2)" stroke="black" stroke-width="2"><line x1="2" x2="8" y1="4" y2="4" stroke-linecap="round" transform="scale(2 1)"/></g>',
	);
	const {output, report} = convert(xml, generic);
	t.assert.ok(!output.includes('stroke'));
	t.assert.ok(Math.abs(report.box.h - 3) < 1e-9);
	t.assert.strictEqual(report.box.w.toFixed(3), '24.000');
});
await test('convert primitives and preserve aspect ratio under compact profile', (t: test.TestContext) => {
	const xml =
		'<svg width="30px" height="20"><rect x="5" y="5" width="20" height="10" rx="2"/></svg>';
	const p = loadProfile('compact');
	const {output} = convert(xml, p);
	const {box} = validate(output, p);
	for (const [key, value] of Object.entries({
		x: 1,
		y: 4.5,
		w: 14,
		h: 7,
		cx: 8,
		cy: 8,
	})) {
		t.assert.ok(Math.abs(box[key as keyof typeof box] - value) < 1e-9);
	}

	t.assert.throws(() => validate(output, generic), /SER-001/u);
});
await test('default selection preserves a white foreground as a cutout and monochrome forces union', (t: test.TestContext) => {
	const xml = fixture('two-colors');
	t.assert.deepStrictEqual(inspect(xml).colors, ['#2658ee', '#ffffff']);
	const automatic = convert(xml, generic);
	t.assert.strictEqual(automatic.report.auto?.strategy, 'cutout');
	t.assert.strictEqual(alpha(automatic.output, 12, 12), 0);
	const {output, report} = convert(xml, generic, {monochrome: true});
	t.assert.strictEqual(report.strategy, 'union');
	t.assert.strictEqual(report.auto, undefined);
	t.assert.strictEqual(alpha(output, 12, 12), 255);
});
await test('unsupported effects and external content stop before conversion', (t: test.TestContext) => {
	for (const item of [
		'<use href="#a"/>',
		'<path style="filter:blur(3px)" d="M0 0H24V24Z"/>',
		'<text>Icon</text>',
		'<image href="x"/>',
		'<g mask="url(#a)"/>',
		'<script/>',
		'<path opacity="var(--alpha)" d="M0 0H24V24Z"/>',
		'<g onclick="x"/>',
		'<path d="M0 0H24V24Z" clip-path="url(#missing)"/>',
	]) {
		t.assert.throws(() => inspect(svg(item)), Review);
	}

	t.assert.throws(() => inspect('<!DOCTYPE svg>' + svg('')), Review);
	t.assert.throws(() => inspect(svg('<path d="M0 0L"/>')), Error);
	t.assert.throws(
		() => convert(svg('<circle cx="2" cy="2" r="8"/>'), generic),
		/clipping/u,
	);
});
await test('titles use the profile encoding and remain plain text', (t: test.TestContext) => {
	const xml = fixture('overlap');
	t.assert.throws(() => convert(xml, simple), /title/u);
	const title = '猫 & <Dog>';
	const {output} = convert(xml, simple, {title});
	t.assert.ok(output.includes('<title>&#29483; &amp; &lt;Dog&gt;</title>'));
	t.assert.strictEqual(validate(output, simple).title, title);
	t.assert.strictEqual(convert(output, simple).output, output);
});
await test('validation catches extra markup, empty fills, fit and precision errors', (t: test.TestContext) => {
	const good = serialize('M0 0h24v24H0Z', '', generic);
	t.assert.throws(() => validate(good + '\n', generic), /SER-001/u);
	t.assert.throws(
		() => validate(good.replace('<path', '<path fill="none"'), generic),
		/SER-001/u,
	);
	t.assert.throws(
		() => validate(good.replace('<path', '<path d="M0 0"/><path'), generic),
		/CORE-001/u,
	);
	for (const [d, rule] of [
		['M0 0h24v12H0Z', /GEO-001/u],
		['M0 0L24 24Z', /CORE-002/u],
		['M-0 0h24v24Z', /NUM-001/u],
		['M0 0h24v23.999999Z', /NUM-001/u],
	] as const) {
		t.assert.throws(() => validate(serialize(d, '', generic), generic), rule);
	}
});
await test('compatibility checks can flag overshoot and count exponent precision', (t: test.TestContext) => {
	const path = 'M0 0h24v24.001H0Z';
	t.assert.match(
		validate(serialize(path, 'Test', simple), simple).warning ?? '',
		/clipping/u,
	);
	t.assert.throws(
		() => validate(serialize(path, 'Test', generic), generic),
		/GEO-001/u,
	);
	validate(serialize('M0 0h24v24H3e-4Z', 'Test', simple), simple);
	t.assert.throws(
		() => validate(serialize('M0 0h24v24H3e-6Z', 'Test', simple), simple),
		/NUM-001/u,
	);
});
await test('comparison marks lost area red and added area blue', (t: test.TestContext) => {
	const a = serialize('M0 0h12v24H0Z', '', generic);
	const b = serialize('M12 0h12v24H12Z', '', generic);
	const {error, png} = compare(a, b, 24);
	t.assert.strictEqual(error, 1);
	t.assert.deepStrictEqual(
		[...png.data.subarray(48 * 4, 49 * 4)],
		[255, 0, 0, 255],
	);
	t.assert.deepStrictEqual(
		[...png.data.subarray(70 * 4, 71 * 4)],
		[0, 0, 255, 255],
	);
});
await test('CLI handles custom profiles and protects existing files', (t: test.TestContext) => {
	const dir = mkdtempSync(join(tmpdir(), 'singlepath-'));
	t.after(() => {
		rmSync(dir, {recursive: true, force: true});
	});
	const file = join(dir, 'icon.svg');
	const preview = join(dir, 'review.png');
	const profile = join(dir, 'settings.json');
	writeFileSync(profile, JSON.stringify({...generic, size: 32, padding: 2}));
	const args = [
		'convert',
		'fixtures/ring.svg',
		'--profile',
		profile,
		'-o',
		file,
		'--preview',
		preview,
	];
	const first = cli(...args);
	t.assert.strictEqual(first.status, 0, first.stderr);
	t.assert.strictEqual(PNG.sync.read(readFileSync(preview)).width, 1536);
	t.assert.strictEqual(cli('validate', file, '--profile', profile).status, 0);
	const original = readFileSync(file, 'utf8');
	t.assert.strictEqual(cli(...args).status, 1);
	t.assert.strictEqual(cli('convert', file, '-o', file).status, 1);
	t.assert.strictEqual(readFileSync(file, 'utf8'), original);
	const other = join(dir, 'other.svg');
	t.assert.strictEqual(
		cli('convert', file, '-o', other, '--preview', preview).status,
		1,
	);
	t.assert.strictEqual(existsSync(other), false);
});
await test('CLI distinguishes review from failure and keeps stdout clean', (t: test.TestContext) => {
	t.assert.strictEqual(cli('inspect', 'fixtures/two-colors.svg').status, 2);
	const review = cli('convert', 'fixtures/overlap.svg', '--profile', 'simple-icons');
	t.assert.strictEqual(review.status, 2);
	t.assert.strictEqual(review.stdout, '');
	const success = cli('convert', 'fixtures/two-colors.svg');
	t.assert.strictEqual(success.status, 0);
	const report = JSON.parse(success.stderr) as ReturnType<typeof convert>['report'];
	t.assert.strictEqual(report.auto?.strategy, 'cutout');
	validate(success.stdout, generic);
});
