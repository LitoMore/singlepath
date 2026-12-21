import {sampleContour} from '../../scripts/winding.ts';
import {splitGeometry} from '../../scripts/areas.ts';
import {treatments} from '../../scripts/convert.ts';
import {dispose} from './runtime.ts';
import {inspect, loadProfile} from './browser.ts';
import type {
	AreaRequest,
	RequestData,
	Result,
	Study,
	StudyRequest,
} from './types.ts';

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

function studyExample(xml: string): Study {
	const {analysis, ranked, recommendation} = treatments(xml, loadProfile('generic'), inspect(xml), {strategy: 'auto'});
	if (!analysis) {
		throw new Error('Choose a multicolor example.');
	}

	const drafts = ranked.map(({candidate, points, score}) => {
		const {strategy, gapMode} = candidate.report;
		return {
			name: gapMode ? 'gap-' + gapMode : strategy,
			strategy,
			path: /<path d="([^"]+)"/u.exec(candidate.output)![1],
			points,
			score,
		};
	});
	return {analysis: analysis(), drafts, recommendation};
}

function convertPreviews(data: RequestData) {
	const {xml, profile, title, cutout, gap, gapMode, precision} = data;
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
	const {results, issues, recommendation} = treatments(xml, p, source, {
		title,
		...data.isAutomatic ? {strategy: 'auto', gap} : {color: selected, gap, gapMode},
	});
	if (recommendation) {
		result.auto = recommendation;
	}

	for (const {before, output, report} of results) {
		const {strategy} = report;
		// Auto ranks both gap placements. Preview the higher scoring one.
		if (result.variants[strategy] !== undefined) {
			continue;
		}

		if (report.gapMode) {
			result.gapMode = report.gapMode;
		}

		if (report.color !== undefined) {
			result.cutout = Array.isArray(report.color) ? report.color : [report.color];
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
	}

	for (const [key, issue] of Object.entries(issues)) {
		const strategy = key as keyof typeof issues;
		if (result.variants[strategy] === undefined) {
			result.issues[strategy] = issue;
		}
	}

	return result;
}

globalThis.postMessage('ready');
globalThis.addEventListener('message', ({data, ports}: MessageEvent<RequestData | AreaRequest | StudyRequest>) => {
	try {
		if ('study' in data) {
			ports[0].postMessage(studyExample(data.study));
		} else if ('path' in data) {
			const parts = splitGeometry(data.path, data.size);
			const samples = data.sample === true ? parts.map(part => sampleContour(part.d)) : undefined;
			ports[0].postMessage({parts, samples});
		} else {
			ports[0].postMessage(convertPreviews(data));
		}
	} catch (error) {
		ports[0].postMessage({error: reason(error)});
	} finally {
		dispose();
	}
});
