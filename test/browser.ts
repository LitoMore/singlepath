import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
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
	const result = await page.evaluate(async ({url, xml}) => {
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
			profiles: [api.loadProfile(), api.loadProfile('compact'), profile],
		};
	}, {url: moduleUrl, xml: fixture});

	t.assert.deepStrictEqual(requests, [moduleUrl]);
	t.assert.deepStrictEqual(result.profiles, [singlepath.loadProfile(), singlepath.loadProfile('compact'), singlepath.loadProfile('simple-icons')]);
	t.assert.ok(result.requiresReview);
	t.assert.strictEqual(result.areas, 2);
	t.assert.strictEqual(result.title, 'Camera');
	t.assert.strictEqual(result.pixels, 512 * 512 * 3 * 4);
	t.assert.match(result.preview, /fill-opacity="0\.2"/u);
	t.assert.doesNotMatch(result.output, /opacity|stroke/u);
	t.assert.strictEqual(singlepath.validate(result.output, singlepath.loadProfile('simple-icons')).title, result.title);
});
