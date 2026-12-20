import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {svgPathBbox} from 'svg-path-bbox';
import {chromium} from 'playwright-core';
import {createTestServer} from '../web/serve.ts';
import * as singlepath from '../scripts/index.ts';

await test('the browser export runs as a standalone ES module', async (t: test.TestContext) => {
	const entry = import.meta.resolve('singlepath/browser');
	t.assert.strictEqual(import.meta.resolve('singlepath'), entry);
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(async () => browser.close());
	const page = await browser.newPage();
	const moduleUrl = 'https://singlepath.test/browser.js';
	const requests: string[] = [];
	await page.route('**/*', async route => {
		requests.push(route.request().url());
		if (route.request().url() === moduleUrl) {
			await route.fulfill({
				path: fileURLToPath(entry),
				contentType: 'text/javascript',
				headers: {'Access-Control-Allow-Origin': '*'},
			});
		} else {
			await route.abort();
		}
	});

	const fixture = await readFile(new URL('../fixtures/duotone.svg', import.meta.url), 'utf8');
	const bloom = await readFile(new URL('../fixtures/bloom.svg', import.meta.url), 'utf8');
	const result = await page.evaluate(async ({url, xml, bloomPath}) => {
		const api = await import(url) as typeof singlepath;
		const profile = api.loadProfile('simple-icons');
		let requiresReview = false;
		try {
			api.convert(xml, profile);
		} catch (error) {
			requiresReview = error instanceof api.Review;
		}

		const source = api.inspect(xml);
		const {output, png} = api.convert(xml, profile, {strategy: 'cutout', color: 'currentColor@0.2'});
		const {title} = api.validate(output, profile);
		const parts = api.splitAreas('M0 0H10V24H0ZM14 0H24V24H14Z');
		return {
			requiresReview,
			output,
			title,
			preview: api.reference(source, [1, 0, 0, 1, 0, 0], 24),
			pixels: png.data.length,
			areas: parts.length,
			petals: api.splitAreas(bloomPath),
			profiles: [api.loadProfile(), api.loadProfile('compact'), profile],
		};
	}, {url: moduleUrl, xml: fixture, bloomPath: / d="([^"]+)"/u.exec(bloom)![1]});

	t.assert.deepStrictEqual(requests, [moduleUrl]);
	t.assert.deepStrictEqual(result.profiles, [singlepath.loadProfile(), singlepath.loadProfile('compact'), singlepath.loadProfile('simple-icons')]);
	t.assert.ok(result.requiresReview);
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
