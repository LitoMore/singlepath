import {sampleContour} from '../../scripts/winding.ts';
import {splitGeometry} from '../../scripts/areas.ts';
import {strategies} from '../../scripts/types.ts';
import {dispose} from './runtime.ts';
import {convert, inspect, loadProfile} from './browser.ts';
import type {AreaRequest, RequestData, Result} from './types.ts';

const reason = (error: unknown) =>
	error instanceof Error ? error.message : String(error);

function paintSwatches({gradients, translucent}: ReturnType<typeof inspect>) {
	const swatches: Result['swatches'] = {};
	for (const [key, gradient] of Object.entries(gradients)) {
		if (!gradient) {
			continue;
		}

		const isRadial = gradient.name === 'radialGradient';
		const stops: string[] = gradient.stops.map(
			({color, offset}) =>
				color + ' ' + (offset * 100) + '%',
		);
		swatches[key] = {
			label: isRadial ? 'Radial gradient' : 'Linear gradient',
			swatch:
					stops.length === 1
						? gradient.stops[0].color
						: (isRadial ? 'radial-gradient(' : 'linear-gradient(90deg, ')
							+ stops.join(', ')
							+ ')',
		};
	}

	for (const [key, layer] of Object.entries(translucent)) {
		if (!layer) {
			continue;
		}

		const {paint, opacity} = layer;
		const percent = Number((100 * opacity).toPrecision(5)) + '%';
		const gradient = swatches[paint];
		const shade = 'rgb(255 255 255 / ' + (1 - opacity) + ')';
		swatches[key] = {
			label: (gradient?.label ?? paint) + ' · ' + percent,
			swatch: gradient?.swatch.includes('gradient(')
				? 'linear-gradient(' + shade + ', ' + shade + '), ' + gradient.swatch
				: 'color-mix(in srgb, ' + (gradient?.swatch ?? paint) + ' ' + percent + ', transparent)',
		};
	}

	return swatches;
}

globalThis.postMessage('ready');
globalThis.addEventListener('message', ({data, ports}: MessageEvent<RequestData | AreaRequest>) => {
	if ('path' in data) {
		try {
			const parts = splitGeometry(data.path, data.size);
			const samples = data.sample === true ? parts.map(part => sampleContour(part.d)) : undefined;
			ports[0].postMessage({parts, samples});
		} catch (error) {
			ports[0].postMessage({error: reason(error)});
		} finally {
			dispose();
		}

		return;
	}

	const {xml, profile, title, cutout, gap, gapMode, precision} = data;
	try {
		const source = inspect(xml);
		const {colors, parts, viewBox} = source;
		const selected = cutout?.filter(paint => colors.includes(paint));
		const result: Result = {
			swatches: paintSwatches(source),
			colors,
			cutout: selected ?? [],
			count: parts.length,
			viewBox,
			variants: {},
			issues: {},
		};
		// Keep preview geometry available while the user enters the required title.
		const preset = loadProfile(profile);
		const p = {
			...preset,
			precision: precision || preset.precision,
			maxPrecision: precision || preset.maxPrecision,
			requireTitle: profile === 'simple-icons' && Boolean(title.trim()),
		};
		for (const strategy of strategies) {
			if (strategy !== 'union' && colors.length < 2) {
				continue;
			}

			try {
				const options = {
					title,
					strategy,
					monochrome: false,
					...(strategy === 'gap'
						? {gap, gapMode}
						: (strategy === 'cutout'
							? {color: selected, suggestCutout: true}
							: {})),
				};
				const {before, output, report} = convert(xml, p, options);
				if (strategy === 'cutout' && report.color !== undefined) {
					result.cutout = Array.isArray(report.color)
						? report.color
						: [report.color];
				}

				result.original = before;
				result.variants[strategy] = {
					svg: output,
					path: /<path d="([^"]+)"/u.exec(output)![1],
					difference: report.alphaDifference,
					precision: 'precision' in report ? report.precision : p.maxPrecision,
					optimization: report.optimizationDifference,
					warning: report.warning,
				};
			} catch (error) {
				result.issues[strategy] = reason(error);
			}
		}

		ports[0].postMessage(result);
	} catch (error) {
		ports[0].postMessage({error: reason(error)});
	}
});
