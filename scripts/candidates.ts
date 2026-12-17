import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createCanvas} from '@napi-rs/canvas';
import {PNG} from 'pngjs';
import type {Profile, Options} from './types.ts';
import {convert} from './convert.ts';
import {inspect, Review} from './input.ts';
import {pixels} from './compare.ts';

function sheet(
	items: Array<{label: string; detail: string; xml: string}>,
	size: number,
) {
	const canvas = createCanvas(items.length * 320, 364);
	const context = canvas.getContext('2d');
	context.fillStyle = '#fff';
	context.fillRect(0, 0, canvas.width, canvas.height);
	const small = Math.min(size, 48);
	for (const [i, {label, detail, xml}] of items.entries()) {
		const x = (i * 320) + 160;
		if (i) {
			context.fillStyle = '#e3e7eb';
			context.fillRect(i * 320, 20, 1, 324);
		}

		for (const [width, y] of [
			[208, 16],
			[small, 256 - (small / 2)],
		]) {
			const buffer = pixels(xml, width);
			const image = context.createImageData(width, width);
			for (let index = 0; index < buffer.length; index += 4) {
				for (let c = 0; c < 3; c++) {
					image.data[index + c] = buffer[index + c] + 255 - buffer[index + 3];
				}

				image.data[index + 3] = 255;
			}

			context.putImageData(image, x - Math.floor(width / 2), Math.floor(y));
		}

		context.textAlign = 'center';
		context.fillStyle = '#182435';
		context.font = 'bold 20px sans-serif';
		context.fillText(label, x, 311);
		context.fillStyle = '#566379';
		context.font = '15px sans-serif';
		context.fillText(detail, x, 337);
	}

	return canvas.toBuffer('image/png');
}

export function candidates(
	xml: string,
	profile: Profile,
	{title, output, color, gap, gapMode}: Options & {output?: string},
) {
	if (!output) {
		throw new Error('Use -o to specify a new directory for candidates.');
	}

	const source = inspect(xml);
	if (source.colors.length < 2) {
		throw new Review('Use convert for a single paint.');
	}

	const results = [];
	const skipped = [];
	for (const options of [
		{strategy: 'union'},
		{strategy: 'cutout', color, suggestCutout: true},
		{strategy: 'gap', gap, gapMode},
	]) {
		try {
			results.push(convert(xml, profile, {title, ...options}));
		} catch (error) {
			if (!(error instanceof Review)) {
				throw error;
			}

			skipped.push({strategy: options.strategy, reason: error.message});
		}
	}

	if (results.length === 0) {
		throw new Review(
			[...new Set(skipped.map(item => item.reason))].join(' '),
		);
	}

	const panels = [
		{
			label: 'Source',
			detail: source.colors.length + ' paints',
			xml: results[0].before,
		},
	];
	const files: Array<[string, string | Uint8Array]> = [];
	for (const {report, output: svg, png} of results) {
		const {strategy} = report;
		let detail = 'All paints';
		if (strategy === 'cutout') {
			detail = Array.isArray(report.color) ? 'Remove ' + report.color.length + ' paints' : 'Remove ' + report.color;
		} else if (strategy === 'gap') {
			detail = report.gapMode + ' · ' + report.gap + ' units';
		}

		panels.push({label: strategy, detail, xml: svg});
		files.push(
			[strategy + '.svg', svg],
			[strategy + '.png', PNG.sync.write(png)],
		);
	}

	files.push(['comparison.png', sheet(panels, profile.size)]);
	const report = {
		status: skipped.length > 0 ? 'needs-review' : 'candidates',
		reviewRequired: true,
		output,
		candidates: results.map(r => r.report),
		skipped,
	};
	files.push(['report.json', JSON.stringify(report, null, 2) + '\n']);
	mkdirSync(output);
	for (const [name, data] of files) {
		writeFileSync(join(output, name), data, {flag: 'wx'});
	}

	return report;
}
