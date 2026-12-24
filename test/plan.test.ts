import test from 'node:test';
import process from 'node:process';
import {spawnSync} from 'node:child_process';
import {
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {
	analyze,
	convert,
	inspect,
	loadProfile,
	Review,
	type Plan,
} from '../scripts/index.ts';
import {pixels} from '../scripts/compare.ts';

const profile = loadProfile();
const launch = readFileSync('fixtures/launch.svg', 'utf8');
const rows = '<svg viewBox="0 0 24 24"><path fill="blue" d="M0 0H12V10H0ZM0 14H12V24H0Z"/><path fill="red" d="M12 0H24V10H12ZM12 14H24V24H12Z"/></svg>';
const cli = (...args: string[]) => spawnSync(process.execPath, ['scripts/singlepath.ts', ...args], {encoding: 'utf8'});

await test('analyze returns an editable JSON plan for each automatic strategy', (t: test.TestContext) => {
	for (const [name, strategy] of [['launch', 'mixed'], ['cells', 'union'], ['duotone', 'cutout'], ['layers', 'gap']]) {
		const xml = readFileSync('fixtures/' + name + '.svg', 'utf8');
		const json = JSON.stringify(analyze(xml, profile));
		const plan = JSON.parse(json) as Plan;
		t.assert.strictEqual(plan.strategy, strategy);
		t.assert.ok(plan.regions.length > 0);
		const result = convert(xml, profile, {plan});
		t.assert.strictEqual(result.output, convert(xml, profile).output);
		t.assert.strictEqual(result.report.auto, undefined);
		t.assert.strictEqual(result.report.strategy, strategy);
	}

	const canonical = convert(launch, profile).output;
	t.assert.strictEqual(convert(canonical, profile, {plan: analyze(canonical, profile)}).output, canonical);
});

await test('edit a gap by treatment without counting elements or regions', (t: test.TestContext) => {
	const plan = analyze(launch, profile);
	t.assert.strictEqual(inspect(launch).parts.length, 4);
	t.assert.deepStrictEqual(plan.regions.map(r => [r.id, r.strategy]), [[0, 'cutout'], [1, 'gap']]);
	for (const region of plan.regions) {
		if (region.strategy === 'gap') {
			region.gap = 0.8;
		}
	}

	plan.regions.reverse();
	const saved = structuredClone(plan);
	const {output, report} = convert(launch, profile, {plan});
	t.assert.strictEqual(output, convert(launch, profile, {strategy: 'mixed', gap: 0.8}).output);
	t.assert.strictEqual(report.gap, 0.8);
	t.assert.deepStrictEqual(plan, saved);
});

await test('a mixed region replays both settings and requires two paints after cutout', (t: test.TestContext) => {
	const xml = readFileSync('fixtures/fox.svg', 'utf8');
	const json = JSON.stringify(analyze(xml, profile));
	const plan = JSON.parse(json) as Plan;
	const [face] = plan.regions;
	if (face.strategy !== 'mixed') {
		throw new Error('Expected a mixed region.');
	}

	t.assert.strictEqual(convert(xml, profile, {plan}).output, convert(xml, profile).output);
	face.gap = 1;
	const edited = convert(xml, profile, {plan});
	t.assert.strictEqual(edited.report.strategy, 'mixed');
	t.assert.strictEqual(edited.output, convert(xml, profile, {strategy: 'mixed', gap: 1}).output);
	face.color = ['#ffddbd'];
	t.assert.notStrictEqual(convert(xml, profile, {plan}).output, edited.output);
	for (const invalid of [[], ['unknown'], face.paints.slice(1)]) {
		face.color = invalid;
		t.assert.throws(() => convert(xml, profile, {plan}), Review);
	}
});

await test('local edits can split a uniform plan and keep repeated colors independent', (t: test.TestContext) => {
	const plan = analyze(rows, profile);
	const top = plan.regions.find(region => region.box.y === 0)!;
	t.assert.strictEqual(top.strategy, 'gap');
	if (top.strategy !== 'gap') {
		throw new Error('Expected a gap.');
	}

	top.gap = 2;
	const {output, report} = convert(rows, profile, {plan});
	t.assert.strictEqual(report.strategy, 'mixed');
	t.assert.strictEqual(report.gap, undefined);
	const alpha = (svg: string, x: number, y: number) => pixels(svg, 240)[(((y * 240) + x) * 4) + 3];
	t.assert.strictEqual(alpha(output, 114, 50), 0);
	t.assert.strictEqual(alpha(output, 114, 190), 255);
	top.gapMode = 'layered';
	t.assert.notStrictEqual(convert(rows, profile, {plan}).output, output);
	plan.regions = plan.regions.map(region => region.id === top.id
		? {...region, strategy: 'cutout', color: ['#ff0000']}
		: {...region, strategy: 'union'});
	const edited = convert(rows, profile, {plan});
	t.assert.strictEqual(edited.report.strategy, 'mixed');
	t.assert.strictEqual(alpha(edited.output, 190, 50), 0);
	t.assert.strictEqual(alpha(edited.output, 190, 190), 255);
});

await test('reject stale, incomplete, conflicting and invalid plans', (t: test.TestContext) => {
	const plan = analyze(launch, profile);
	t.assert.throws(() => convert(launch.replace('M1 19', 'M2 19'), profile, {plan}), Review);
	t.assert.throws(() => convert(launch, {...profile, size: 48}, {plan}), Review);
	for (const options of [{strategy: 'auto'}, {gap: 1}, {color: 'red'}, {gapMode: 'layered'}, {monochrome: true}] as const) {
		t.assert.throws(() => convert(launch, profile, {plan, ...options}), /cannot be combined/u);
	}

	const [body, flame] = plan.regions;
	for (const regions of [
		[body],
		[body, body],
		[body, {...flame, paints: []}],
		[body, {...flame, gap: 0}],
		[body, {...flame, gapMode: 'other'}],
		[{...body, color: ['#ff502e']}, flame],
		[{...body, color: body.paints}, flame],
		[{...body, strategy: 'mixed'}, flame],
	]) {
		const invalid = {...plan, regions};
		t.assert.throws(() => convert(launch, profile, {plan: invalid as Plan}), Review);
	}
});

await test('CLI exports and applies an editable plan without overwriting it', (t: test.TestContext) => {
	const dir = mkdtempSync(join(tmpdir(), 'singlepath-plan-'));
	t.after(() => {
		rmSync(dir, {recursive: true, force: true});
	});
	const file = join(dir, 'plan.json');
	const input = 'fixtures/launch.svg';
	const run = cli('analyze', input, '--gap', '0.7', '--title', 'Flight', '-o', file);
	t.assert.strictEqual(run.status, 0, run.stderr);
	t.assert.strictEqual(cli('analyze', input, '-o', file).status, 1);
	const plan = JSON.parse(readFileSync(file, 'utf8')) as Plan;
	t.assert.deepStrictEqual(plan, analyze(launch, profile, {gap: 0.7, title: 'Flight'}));
	plan.regions = plan.regions.map(region => ({...region, strategy: 'union'}));
	writeFileSync(file, JSON.stringify(plan));
	const replay = cli('convert', input, '--plan', file);
	t.assert.strictEqual(replay.status, 0, replay.stderr);
	t.assert.strictEqual(replay.stdout, convert(launch, profile, {strategy: 'union', title: 'Flight'}).output);
	t.assert.strictEqual(cli('convert', 'fixtures/layers.svg', '--plan', file).status, 2);
	t.assert.strictEqual(cli('convert', input, '--plan', file, '--gap', '1').status, 1);
});
