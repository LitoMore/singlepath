import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {svgPathBbox} from 'svg-path-bbox';
import {chromium} from 'playwright-core';
import {buildCanvasImport, createTestServer} from '../web/serve.ts';
import * as singlepath from '../scripts/index.ts';

await test('the root browser export runs with only its packaged ES modules', async (t: test.TestContext) => {
	const entry = import.meta.resolve('singlepath');
	t.assert.strictEqual(entry, new URL('../dist/browser.js', import.meta.url).href);
	t.assert.throws(() => import.meta.resolve('singlepath/browser'), {code: 'ERR_PACKAGE_PATH_NOT_EXPORTED'});
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage();
	const moduleUrl = 'https://singlepath.test/browser.js';
	const requests: string[] = [];
	const modules = ['browser.js', 'browser-canvas.js', 'browser-full.js'];
	await page.route('**/*', async route => {
		const url = route.request().url();
		requests.push(url);
		const name = modules.find(file => new URL(file, moduleUrl).href === url);
		if (name) {
			await route.fulfill({
				path: fileURLToPath(new URL(name, entry)),
				contentType: 'text/javascript',
				headers: {'Access-Control-Allow-Origin': '*'},
			});
		} else {
			await route.abort();
		}
	});

	const fixture = await readFile(new URL('../fixtures/duotone.svg', import.meta.url), 'utf8');
	const launchSource = await readFile(new URL('../fixtures/launch.svg', import.meta.url), 'utf8');
	const bloom = await readFile(new URL('../fixtures/bloom.svg', import.meta.url), 'utf8');
	const result = await page.evaluate(async ({url, xml, launch, bloomPath}) => {
		const api = await import(url) as typeof singlepath;
		const profile = api.loadProfile('simple-icons');
		const plan = api.analyze(launch, profile);
		for (const region of plan.regions) {
			if (region.strategy === 'gap') {
				region.gap = 0.8;
			}
		}

		const edited = api.convert(launch, profile, {plan});
		const automatic = api.convert(xml, profile);
		let requiresReview = false;
		try {
			api.convert(xml, profile, {title: ''});
		} catch (error) {
			requiresReview = error instanceof api.Review;
		}

		const source = api.inspect(xml);
		const {output, png} = api.convert(xml, profile, {strategy: 'cutout', color: 'currentColor@0.2'});
		const {title} = api.validate(output, profile);
		const parts = api.splitAreas('M0 0H10V24H0ZM14 0H24V24H14Z');
		return {
			planned: edited.output,
			expected: api.convert(launch, profile, {strategy: 'mixed', gap: 0.8}).output,
			regionCount: edited.report.regions?.length,
			requiresReview,
			automaticOutput: automatic.output,
			strategy: automatic.report.auto?.strategy,
			output,
			title,
			preview: api.reference(source, [1, 0, 0, 1, 0, 0], 24),
			pixels: png.data.length,
			areas: parts.length,
			petals: api.splitAreas(bloomPath),
			canvasPetals: api.splitAreasCanvas(bloomPath),
			profiles: [api.loadProfile(), api.loadProfile('compact'), profile],
		};
	}, {
		url: moduleUrl, xml: fixture, launch: launchSource, bloomPath: / d="([^"]+)"/u.exec(bloom)![1],
	});

	t.assert.strictEqual(result.regionCount, 2);
	t.assert.strictEqual(result.planned, result.expected);
	t.assert.deepStrictEqual(requests.toSorted(), modules.map(file => new URL(file, moduleUrl).href).toSorted());
	t.assert.deepStrictEqual(result.canvasPetals, result.petals);
	t.assert.deepStrictEqual(result.profiles, [singlepath.loadProfile(), singlepath.loadProfile('compact'), singlepath.loadProfile('simple-icons')]);
	t.assert.ok(result.requiresReview);
	t.assert.strictEqual(result.strategy, 'cutout');
	t.assert.strictEqual(result.automaticOutput, result.output);
	t.assert.strictEqual(result.areas, 2);
	t.assert.deepStrictEqual(result.petals.map(d => {
		const [left, top, right, bottom] = svgPathBbox(d);
		const angle = Math.atan2(left + right - 24, 24 - top - bottom);
		return (Math.round(angle * 6 / Math.PI) + 12) % 12;
	}), Array.from({length: 12}, (_, i) => i));
	t.assert.strictEqual(result.title, 'Camera');
	t.assert.strictEqual(result.pixels, 512 * 512 * 3 * 4);
	t.assert.match(result.preview, /fill-opacity="0\.2"/u);
	t.assert.doesNotMatch(result.output, /opacity|stroke/u);
	t.assert.strictEqual(singlepath.validate(result.output, singlepath.loadProfile('simple-icons')).title, result.title);
});

await test('a downstream Canvas-only import keeps PathKit and drops resvg', async (t: test.TestContext) => {
	const {output} = await buildCanvasImport();
	t.assert.strictEqual(output.length, 1);
	const [chunk] = output;
	t.assert.strictEqual(chunk.type, 'chunk');
	t.assert.strictEqual(chunk.code.match(/data:application\/wasm;base64,/gu)?.length, 1);
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage();
	const parts = await page.evaluate(async code => {
		const url = URL.createObjectURL(new Blob([code], {type: 'text/javascript'}));
		const {splitAreasCanvas} = await import(url) as typeof singlepath;
		return splitAreasCanvas('M0 0H24V24H0ZM4 4V20H20V4Zm4 4h8v8H8Z');
	}, chunk.code);
	t.assert.strictEqual(parts.length, 2);
	t.assert.strictEqual(parts[0].match(/M/gu)?.length, 2);
});

await test('the sorting guide opens directly from documentation links', async (t: test.TestContext) => {
	const server = await createTestServer();
	t.after(async () => server.close());
	await server.listen();
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage({reducedMotion: 'no-preference', permissions: ['clipboard-read', 'clipboard-write']});
	const editor = server.resolvedUrls!.local[0] + '?gap=1';
	const link = editor + '#how-sorting-works';
	const lesson = page.getByRole('dialog', {name: 'How sorting works'});
	const areas = page.getByRole('button', {name: 'Areas', exact: true});
	const guide = page.getByRole('button', {name: 'How sorting works', exact: true});
	// On a cold visit the guide can load before the worker finishes initializing WebAssembly.
	await page.context().route('**/*.wasm', async route => {
		await delay(1200);
		await route.continue();
	}, {times: 1});
	await page.goto(link);
	await lesson.getByRole('button', {name: 'Pause', exact: true}).click();
	t.assert.strictEqual(page.url(), link);
	await page.keyboard.press('Escape');
	await lesson.waitFor({state: 'detached'});
	t.assert.strictEqual(page.url(), editor);
	await guide.waitFor();
	t.assert.strictEqual(await areas.getAttribute('aria-pressed'), 'true');
	t.assert.ok(await guide.and(page.locator(':focus')).isVisible());
	await page.keyboard.press('Enter');
	await lesson.getByRole('button', {name: 'Play', exact: true}).waitFor();
	await lesson.getByRole('button', {name: 'Share', exact: true}).click();
	await lesson.getByRole('button', {name: 'Link copied', exact: true}).waitFor();
	const shared = await page.evaluate<string>('navigator.clipboard.readText()');
	t.assert.strictEqual(shared, server.resolvedUrls!.local[0] + '#how-sorting-works');
	t.assert.strictEqual(page.url(), editor);
	await page.keyboard.press('Escape');
	await page.reload();
	await areas.waitFor();
	t.assert.strictEqual(await areas.getAttribute('aria-pressed'), 'false');
	t.assert.ok(await lesson.isHidden());

	await page.setViewportSize({width: 390, height: 844});
	await page.emulateMedia({reducedMotion: 'reduce'});
	await page.goto(link);
	await lesson.getByRole('button', {name: 'Play', exact: true}).waitFor();
	await page.goBack();
	await lesson.waitFor({state: 'detached'});
	t.assert.strictEqual(await areas.getAttribute('aria-pressed'), 'true');
	await page.goForward();
	await lesson.getByRole('button', {name: 'Close'}).click();
	t.assert.strictEqual(page.url(), editor);
	await guide.waitFor();
	const bounds = await guide.boundingBox();
	t.assert.ok(bounds);
	t.assert.ok(bounds.y >= 0);
	t.assert.ok(bounds.y + bounds.height <= page.viewportSize()!.height);

	await page.context().route('**/*.wasm', async route => route.abort());
	await page.goto(shared);
	await lesson.getByRole('alert').waitFor();
	t.assert.match(await lesson.getByRole('alert').innerText(), /Reload the page/u);
});

await test('the Areas editor keeps colors on shapes when reordering and exports a separate SVG', async (t: test.TestContext) => {
	const server = await createTestServer();
	t.after(async () => server.close());
	await server.listen();
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage({permissions: ['clipboard-read', 'clipboard-write']});
	await page.goto(server.resolvedUrls!.local[0]);
	const button = (name: string) => page.getByRole('button', {name, exact: true});
	await button('Import SVG').click();
	await button('bloom').click();
	await button('Areas').waitFor();
	await page.evaluate('document.fonts.ready');
	const layout = async () => Promise.all([
		page.locator('.output').boundingBox(),
		page.locator('.workspace').boundingBox(),
		page.locator('.stage').first().boundingBox(),
		button('Areas').boundingBox(),
		page.locator('.codeBox:visible').boundingBox(),
		page.locator('.export:visible').boundingBox(),
	]);
	const initial = await layout();
	const original = await page.locator('.codeBox pre:visible').textContent();
	const guide = button('How sorting works');
	t.assert.ok(await guide.isHidden());
	await button('Areas').click();
	await button('Area 2').waitFor();
	t.assert.deepStrictEqual(await layout(), initial);
	const order = page.getByRole('combobox', {name: 'Order'});
	t.assert.strictEqual(await order.inputValue(), 'auto');
	t.assert.deepStrictEqual(await order.locator('option').allTextContents(), ['Auto', 'Clockwise', 'Counterclockwise', 'Reading order']);
	await button('Area 2').click();
	const path = await page.getByLabel('Area path data').innerText();
	await page.getByLabel('Color area 2', {exact: true}).fill('#102030');
	const url = page.url();
	await guide.click();
	const lesson = page.getByRole('dialog', {name: 'How sorting works'});
	await lesson.getByRole('button', {name: 'Play', exact: true}).waitFor();
	t.assert.strictEqual(page.url(), url);
	await button('Order').click();
	t.assert.strictEqual(await lesson.locator('.sortNumber').count(), 12);
	await button('Grid').click();
	await button('Check').click();
	await lesson.getByText('Reading order', {exact: true}).waitFor();
	await button('Move a dot').click();
	await button('1.25').click();
	await lesson.getByText('Clockwise', {exact: true}).waitFor();
	await button('1.30').click();
	await lesson.getByText('Reading order', {exact: true}).waitFor();
	await button('Show math').click();
	await lesson.getByText('Testing the ring').waitFor();
	await page.keyboard.press('Escape');
	await lesson.waitFor({state: 'detached'});
	t.assert.strictEqual(page.context().pages().length, 1);
	t.assert.strictEqual(await page.getByLabel('Color area 2', {exact: true}).inputValue(), '#102030');
	await order.selectOption('counterclockwise');
	t.assert.strictEqual(await page.getByLabel('Color area 12').inputValue(), '#102030');
	await button('Copy path').click();
	t.assert.strictEqual(await page.evaluate<string>('navigator.clipboard.readText()'), path);

	async function download(name: string) {
		const pending = page.waitForEvent('download');
		await page.getByRole('link', {name, exact: true}).click();
		const file = await pending;
		return readFile(await file.path(), 'utf8');
	}

	const paths = JSON.parse(await download('Paths JSON')) as string[];
	t.assert.strictEqual(paths.length, 12);
	t.assert.strictEqual(paths[11], path);
	const colored = await download('Colored SVG');
	t.assert.ok(colored.includes(`<path fill="#102030" d="${path}"/>`));
	t.assert.deepStrictEqual(Array.from(colored.matchAll(/ d="([^"]+)"/gu), match => match[1]), paths);
	await button('SVG').click();
	t.assert.deepStrictEqual(await layout(), initial);
	t.assert.strictEqual(await page.locator('.codeBox pre:visible').textContent(), original);
	await page.setViewportSize({width: 390, height: 844});
	await button('Path data').click();
	t.assert.ok(await guide.isHidden());
	const narrow = await layout();
	await button('Areas').click();
	t.assert.ok(await guide.isVisible());
	t.assert.deepStrictEqual(await layout(), narrow);
	t.assert.strictEqual(await page.getByLabel('Color area 12').inputValue(), '#102030');
});

await test('Auto picks the treatment and Areas visits the sixteen dots cell by cell', async (t: test.TestContext) => {
	const server = await createTestServer();
	t.after(async () => server.close());
	await server.listen();
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage({viewport: {width: 390, height: 844}});
	await page.goto(server.resolvedUrls!.local[0]);
	const button = (name: string) => page.getByRole('button', {name, exact: true});
	const auto = page.getByRole('switch', {name: 'Auto-select strategy'});
	const mixed = page.locator('.panel.selected img[alt="Mixed"]');
	await mixed.waitFor();
	t.assert.deepStrictEqual(await page.locator('.panelTitle > span:first-child').allTextContents(), ['Original', 'Union', 'Cutout', 'Gap', 'Mixed']);
	t.assert.strictEqual(await page.getByLabel('Title', {exact: true}).inputValue(), 'Launch');
	t.assert.strictEqual(await page.locator('.strategyResult').innerText(), 'Mixed');
	t.assert.strictEqual(await page.locator('.panel.selected .caption').innerText(), 'Cutout + Layered Gap');
	await page.locator('.panel img[alt="Gap"]').click();
	await page.locator('.panel img[alt="Mixed"]').click();
	t.assert.strictEqual(await auto.getAttribute('aria-checked'), 'false');
	const preview = await mixed.getAttribute('src');
	await page.locator('.gapWidth input').press('ArrowRight');
	await mixed.and(page.locator('img:not([src="' + preview + '"])')).waitFor();
	await button('Reset').click();
	await mixed.waitFor();
	t.assert.strictEqual(await auto.getAttribute('aria-checked'), 'true');
	t.assert.strictEqual(await page.locator('.gapWidth input').inputValue(), '0.5');
	await button('Import SVG').click();
	await button('layers').click();
	await page.locator('.panel.selected img[alt="Gap"]').waitFor();
	t.assert.strictEqual(await page.locator('.strategyResult').innerText(), 'Layered Gap');
	await button('Import SVG').click();
	await button('duotone').click();
	await page.locator('.panel.selected img[alt="Cutout"]').waitFor();
	t.assert.strictEqual(await auto.getAttribute('aria-checked'), 'true');
	t.assert.strictEqual(await page.locator('.strategyResult').innerText(), 'Cutout');
	await page.locator('.panel img[alt="Union"]').click();
	t.assert.strictEqual(await auto.getAttribute('aria-checked'), 'false');
	t.assert.strictEqual(await page.locator('.strategyResult').innerText(), '');
	await auto.click();
	await page.locator('.panel.selected img[alt="Cutout"]').waitFor();
	await page.locator('input[type="file"]').setInputFiles(fileURLToPath(new URL('../fixtures/cells.svg', import.meta.url)));
	await page.locator('.panel.selected img[alt="Union"]').waitFor();
	await button('Areas').click();
	await button('Area 17').waitFor();
	const paths = await page.locator('.areaPreview svg > path').all();
	const data = await Promise.all(paths.slice(1).map(async path => path.getAttribute('d')));
	const dots = data.map(d => {
		const [x, y] = svgPathBbox(d!);
		return Number(x > 12) + (2 * Number(y > 12));
	});
	t.assert.deepStrictEqual(dots, Array.from({length: 16}, (_, i) => Math.floor(i / 4)));
});

await test('the strategy guide compares real drafts, explains scores and lets the circle change the winner', async (t: test.TestContext) => {
	const server = await createTestServer();
	t.after(async () => server.close());
	await server.listen();
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage({permissions: ['clipboard-read', 'clipboard-write']});
	const base = server.resolvedUrls!.local[0];
	const hash = '#how-strategy-selection-works';
	const title = 'How strategy selection works';
	const lesson = page.getByRole('dialog', {name: title});
	const button = (name: string) => lesson.getByRole('button', {name, exact: true});
	await page.goto(base + hash);
	await button('Pause').click();
	await button('Share').click();
	await button('Link copied').waitFor();
	t.assert.strictEqual(await page.evaluate<string>('navigator.clipboard.readText()'), base + hash);
	const diagram = lesson.locator('.studyMap');
	t.assert.strictEqual(await button('Launch').getAttribute('aria-pressed'), 'true');
	t.assert.strictEqual(await diagram.locator('svg .studyPaint path').count(), 4);
	await button('Boundaries').click();
	const overlays = diagram.locator('svg .studyEdges path');
	t.assert.strictEqual(await overlays.count(), 3);
	const seams = lesson.getByRole('button', {name: /Shared edges/u});
	await seams.click();
	t.assert.strictEqual(await seams.getAttribute('aria-pressed'), 'false');
	t.assert.strictEqual(await overlays.count(), 2);
	await button('Compare').click();
	t.assert.strictEqual(await lesson.locator('.studyCompare b').last().innerText(), 'Mixed');
	await button('Cutout').click();
	await lesson.getByLabel('Show differences').check();
	t.assert.strictEqual(await lesson.locator('.studyCompare mask').count(), 5);
	await button('Score').click();
	const bars = lesson.locator('.studyChart button');
	const scores = await bars.locator('strong').allTextContents();
	const xml = await readFile(new URL('../fixtures/launch.svg', import.meta.url), 'utf8');
	const {report} = singlepath.convert(xml, singlepath.loadProfile(), {strategy: 'auto'});
	t.assert.deepStrictEqual(scores, Object.values(report.auto!.scores).map(String));
	await bars.first().click();
	await lesson.getByText('Local treatments', {exact: true}).waitFor();
	await button('Show math').click();
	await lesson.getByText('How the scores add up').waitFor();
	await button('Back to steps').click();
	await button('Decision').click();
	await lesson.getByText('Why Mixed?').waitFor();
	await lesson.getByText(/cyan window/u).waitFor();
	await button('Fox').click();
	await lesson.getByText(/whole face is one connected region/u).waitFor();
	const stages = lesson.locator('.studyWinner path');
	const frames = await stages.all();
	t.assert.strictEqual(frames.length, 3);
	const paths = await Promise.all(frames.map(async item => item.getAttribute('d')));
	// Sample the lesson clock directly so slow frames cannot skip a stage.
	const labels = await page.evaluate<string[]>(`(() => {
		const sequence = document.querySelector('.studySequence');
		const stages = [...sequence.querySelectorAll('strong')];
		const labels = [0.1, 0.45, 0.8, 1].map(time => {
			sequence.style.setProperty('--sortTime', String(time));
			return stages.filter(stage => getComputedStyle(stage).opacity === '1').map(stage => stage.textContent).join();
		});
		sequence.style.removeProperty('--sortTime');
		return labels;
	})()`);
	t.assert.deepStrictEqual(labels, ['Union', 'Cutout', 'Layered Gap', 'Mixed']);
	await button('Boundaries').click();
	await lesson.getByText(/cheek boundary/u).waitFor();
	await button('Compare').click();
	const previews = await Promise.all(['Mixed', 'Cutout', 'Union'].map(async name => button(name).locator('span svg').first().locator('path').getAttribute('d')));
	t.assert.deepStrictEqual(previews, paths);

	await button('Decision').click();
	async function checkSequence(name: string, detail: string) {
		await button(name).click();
		await lesson.getByText(detail).waitFor();
		t.assert.strictEqual(await lesson.locator('.studySequence mask').count(), 2);
		t.assert.strictEqual(await lesson.locator('.studyResult').innerText(), 'Mixed');
	}

	await checkSequence('Ladybug', 'six spots');
	await checkSequence('Mushroom', 'three spots');
	await checkSequence('Gamepad', 'directional pad');
	await checkSequence('Camera', 'lens ring');
	await button('Launch').click();
	await lesson.getByText(/cyan window/u).waitFor();
	t.assert.strictEqual(await lesson.locator('.studyWinner mask').count(), 0);
	await button('Layers').click();
	await lesson.getByText('Why Layered Gap?').waitFor();
	await button('Duotone').click();
	await lesson.getByText('Why Cutout?').waitFor();
	await page.keyboard.press('Escape');
	await lesson.waitFor({state: 'detached'});
	t.assert.strictEqual(page.url(), base);
	const guide = page.getByRole('button', {name: title});
	t.assert.ok(await guide.and(page.locator(':focus')).isVisible());
	await page.setViewportSize({width: 390, height: 844});
	await page.emulateMedia({reducedMotion: 'reduce'});
	await guide.click();
	await button('Fox').click();
	await button('Decision').click();
	await lesson.getByText(/whole face is one connected region/u).waitFor();
	const opacity = await page.evaluate<string[]>('Array.from(document.querySelectorAll(".studyWinner path"), item => getComputedStyle(item).opacity)');
	t.assert.deepStrictEqual(opacity, ['1', '0', '0']);
	t.assert.ok(await lesson.evaluate((node: {scrollWidth: number; clientWidth: number}) => node.scrollWidth <= node.clientWidth));
	await button('Move a shape').click();
	const result = lesson.locator('.sortExperiment [aria-live]');
	await result.filter({hasText: 'Layered Gap'}).waitFor();
	await button('Apart').click();
	await result.filter({hasText: 'Union'}).waitFor();
	await button('Inside').click();
	await result.filter({hasText: 'Cutout'}).waitFor();
	const circle = await lesson.locator('.studyMove circle').boundingBox();
	t.assert.ok(circle);
	const y = circle.y + (circle.height / 2);
	await page.mouse.move(circle.x + (circle.width / 2), y);
	await page.mouse.down();
	await page.mouse.move(circle.x + (1.6 * circle.width), y);
	await page.mouse.up();
	await result.filter({hasText: 'Layered Gap'}).waitFor();
	await button('Close').click();
	t.assert.strictEqual(await page.locator('.panel.selected img').getAttribute('alt'), 'Mixed');
});

await test('region edits stay local, survive comparison and drive the exported SVG', async (t: test.TestContext) => {
	const server = await createTestServer();
	t.after(async () => server.close());
	await server.listen();
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage({viewport: {width: 1280, height: 800}});
	page.setDefaultTimeout(8000);
	await page.goto(server.resolvedUrls!.local[0]);
	const button = (name: string) => page.getByRole('button', {name, exact: true});
	const editor = page.getByRole('region', {name: 'Edit regions', exact: true});
	const selected = page.locator('.comparison .selected img');
	const flames = editor.locator('.regionMap path').nth(1);
	const custom = page.locator('.comparison img[alt=Custom]');
	const download = page.getByRole('link', {name: 'Download', exact: true});
	const gap = editor.getByRole('slider');
	await button('Edit regions').click();
	await flames.hover();
	t.assert.strictEqual(await flames.getAttribute('class'), 'highlighted');
	await flames.click();
	t.assert.strictEqual(await button('Region 2').getAttribute('aria-pressed'), 'true');
	t.assert.strictEqual(await gap.inputValue(), '0.5');
	await gap.press('ArrowRight');
	t.assert.strictEqual(await button('Gap').getAttribute('aria-pressed'), 'true');
	await button('Region 1').click();
	t.assert.strictEqual(await button('Auto').getAttribute('aria-pressed'), 'true');
	await button('Union').click();
	await button('Auto').click();
	await button('Region 2').click();
	t.assert.strictEqual(await gap.inputValue(), '0.6');
	await editor.locator('.stage[aria-busy=false] img').waitFor();
	const expected = await editor.getByAltText('Region result').getAttribute('src');
	await button('Done').click();
	await custom.waitFor();
	t.assert.strictEqual(await selected.getAttribute('alt'), 'Custom');
	t.assert.strictEqual(await page.locator('.comparison .panel img').last().getAttribute('alt'), 'Mixed');
	const edit = await download.getAttribute('href');
	t.assert.ok(edit);
	t.assert.strictEqual(edit, expected);
	singlepath.validate(decodeURIComponent(edit.split(',', 2)[1]), singlepath.loadProfile());
	await page.locator('.comparison img[alt=Mixed]').click();
	t.assert.notStrictEqual(await download.getAttribute('href'), edit);
	await custom.click();
	t.assert.strictEqual(await download.getAttribute('href'), edit);
	await page.setViewportSize({width: 390, height: 844});
	await button('Review regions').click();
	await button('Region 2').click();
	t.assert.strictEqual(await gap.inputValue(), '0.6');
	await button('Centered').click();
	await button('Reset all').click();
	t.assert.strictEqual(await gap.inputValue(), '0.5');
	t.assert.strictEqual(await page.evaluate<number>('document.documentElement.scrollWidth'), 390);
	await button('Cancel').click();
	t.assert.strictEqual(await download.getAttribute('href'), edit);
	await button('Edit regions').click();
	await button('Reset all').click();
	await button('Done').click();
	await page.locator('.comparison .selected img[alt=Mixed]').waitFor();
	await custom.waitFor({state: 'detached'});
	await button('Import SVG').click();
	await button('layers').click();
	await button('Edit regions').click();
	await button('Region 1').waitFor();
	t.assert.strictEqual(await editor.locator('.regionMap path').count(), 1);
	await button('Cutout').click();
	t.assert.strictEqual(await editor.locator('.paint').count(), 3);
	await button('Cancel').click();
	t.assert.strictEqual(await selected.getAttribute('alt'), 'Gap');
	await button('Import SVG').click();
	await button('fox').click();
	await page.locator('.comparison .selected img[alt=Mixed]').waitFor();
	t.assert.strictEqual(await page.locator('.comparison .selected .caption').innerText(), 'Cutout + Layered Gap');
	await button('Edit regions').click();
	await button('Region 1').waitFor();
	t.assert.strictEqual(await editor.locator('.regionMap path').count(), 1);
	t.assert.strictEqual(await editor.locator('.paint[aria-pressed=true]').count(), 1);
	await gap.press('ArrowRight');
	t.assert.strictEqual(await button('Mixed').getAttribute('aria-pressed'), 'true');
	await button('Done').click();
	await custom.waitFor();
});
