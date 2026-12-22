import {sampleContour} from '../../scripts/winding.ts';
import {splitGeometry} from '../../scripts/areas.ts';
import {convert, treatments} from '../../scripts/convert.ts';
import {describeRegions} from '../../scripts/geometry.ts';
import {bounds} from '../../scripts/profile.ts';
import {createPlan} from '../../scripts/plan.ts';
import {dispose} from './runtime.ts';
import {inspect, loadProfile} from './browser.ts';
import type {
	AreaRequest,
	RegionPreview,
	RegionRequest,
	RegionResult,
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

function previewProfile({profile, precision}: RequestData) {
	const preset = loadProfile(profile);
	return {
		...preset,
		precision: precision || preset.precision,
		maxPrecision: precision || preset.maxPrecision,
		// The UI blocks export while a required title is missing. Keep the
		// profile stable so typing a title doesn't invalidate local edits.
		requireTitle: false,
	};
}

function preview({output, report}: Pick<ReturnType<typeof convert>, 'output' | 'report'>, maxPrecision: number): RegionPreview {
	return {
		svg: output,
		path: /<path d="([^"]+)"/u.exec(output)![1],
		difference: report.alphaDifference,
		precision: 'precision' in report ? report.precision : maxPrecision,
		optimization: report.optimizationDifference,
		warning: report.warning,
	};
}

// Only the editor needs the source contours. Keep them out of saved plans.
function editRegions({edit, draft}: RegionRequest): RegionResult {
	const {xml, title, gap} = edit;
	const profile = previewProfile(edit);
	const result = convert(xml, profile, draft ? {title, plan: draft} : {title, gap});
	const image = preview(result, profile.maxPrecision);
	if (draft) {
		return {preview: image};
	}

	const source = inspect(xml);
	const layout = describeRegions(source);
	const plan = createPlan(xml, profile, layout, result.report);
	const paths = layout.map(region => region.d);
	const {cx, cy, w, h} = bounds(paths.join(''));
	const size = Math.max(w, h) * profile.size / (profile.size - (2 * profile.padding));
	const viewBox = [cx - (size / 2), cy - (size / 2), size, size].join(' ');
	return {
		preview: image,
		layout: {
			plan, paths, viewBox, original: result.before,
		},
	};
}

function convertPreviews(data: RequestData) {
	const {xml, title, cutout, gap, gapMode} = data;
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
	const p = previewProfile(data);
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

		if (report.regions) {
			result.regions = report.regions;
		}

		if (report.gapMode) {
			result.gapMode = report.gapMode;
		}

		if (report.color !== undefined) {
			result.cutout = Array.isArray(report.color) ? report.color : [report.color];
		}

		result.original = before;
		result.variants[strategy] = preview({output, report}, p.maxPrecision);
	}

	if (data.plan) {
		try {
			result.variants.custom = preview(convert(xml, p, {plan: data.plan, title}), p.maxPrecision);
		} catch (error) {
			result.issues.custom = reason(error);
		}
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
globalThis.addEventListener('message', ({data, ports}: MessageEvent<RequestData | AreaRequest | StudyRequest | RegionRequest>) => {
	try {
		if ('edit' in data) {
			ports[0].postMessage(editRegions(data));
		} else if ('study' in data) {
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
