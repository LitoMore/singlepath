import {optimize, type PluginsParams} from 'svgo';
import {
	strategies,
	type Options,
	type Decision,
	type Profile,
	type Strategy,
	type Source,
} from './types.ts';
import {rankTreatments} from './auto.ts';
import {createPlan, readPlan} from './plan.ts';
import {describeRegions, geometry, MixedUnavailable} from './geometry.ts';
import {
	inspect,
	validPath,
	Review,
	paint,
} from './input.ts';
import {serialize, validate} from './profile.ts';
import {compare, reference} from './compare.ts';

const strategyNames = new Set<string>(strategies);

function isStrategy(value: string): value is Strategy {
	return strategyNames.has(value);
}

function compact(d: string, precision: number) {
	const parameters: PluginsParams['convertPathData'] = {
		floatPrecision: precision,
		noSpaceAfterFlags: false,
		// @ts-expect-error SVGO 4 accepts false to disable arc fitting but only declares the options object.
		makeArcs: false,
	};
	const xml = optimize('<svg><path d="' + d + '"/></svg>', {
		plugins: [{name: 'convertPathData', params: parameters}],
	}).data;
	return / d="([^"]+)"/u.exec(xml)?.[1] ?? d;
}

type Conversion = ReturnType<typeof convertOne>;
type Recommendation = ReturnType<typeof rankTreatments>['recommendation'];
type Result = Omit<Conversion, 'report'> & {report: Conversion['report'] & {auto?: Recommendation}};

export function analyze(xml: string, profile: Profile, {gap, title}: {gap?: number; title?: string} = {}) {
	const source = inspect(xml);
	const {results} = treatments(xml, profile, source, {strategy: 'auto', gap, title});
	const {report} = results[0];
	return createPlan(xml, profile, report.regions ?? describeRegions(source), report);
}

export function convert(xml: string, p: Profile, options: Options = {}): Result {
	if (options.plan !== undefined) {
		if (options.strategy !== undefined || options.monochrome === true || options.gap !== undefined
			|| options.gapMode !== undefined || options.color !== undefined || options.suggestCutout === true) {
			throw new Error('A plan cannot be combined with strategy, monochrome, gap, gap mode or color overrides.');
		}

		const decision = readPlan(xml, p, options.plan);
		return applyDecision(xml, p, inspect(xml), {...decision, title: options.title ?? options.plan.title});
	}

	const {monochrome = false, strategy = monochrome ? 'union' : 'auto'} = options;
	if (monochrome && strategy !== 'union') {
		throw new Error('--monochrome is an alias for --strategy union.');
	}

	if (strategy !== 'auto') {
		if (!isStrategy(strategy)) {
			throw new Error('Choose auto, mixed, union, cutout or gap.');
		}

		return convertOne(xml, p, {...options, strategy}, inspect(xml));
	}

	if (options.color !== undefined || options.gapMode !== undefined) {
		throw new Error('Auto chooses its own strategy, cutout paints and gap mode.');
	}

	const {results, recommendation} = treatments(xml, p, inspect(xml), {...options, strategy});
	const best = results[0];
	return {...best, report: {...best.report, auto: recommendation!}};
}

// The editor displays the same validated candidates used for selection.
export function treatments(xml: string, p: Profile, source: Source, {title, gap, strategy, gapMode, color}: Options) {
	const isAuto = strategy === 'auto';
	const results: Conversion[] = [];
	const issues: Partial<Record<Strategy, string>> = {};
	const choices: Array<Options & {strategy: Strategy}> = [{strategy: 'union'}];
	if (source.colors.length > 1) {
		choices.push({strategy: 'cutout', color});
		for (const mode of isAuto ? ['centered', 'layered'] : [gapMode]) {
			choices.push({strategy: 'gap', gapMode: mode, gap});
		}

		choices.push({strategy: 'mixed', gap});
	}

	for (const choice of choices) {
		try {
			results.push(convertOne(xml, p, {
				...choice, title, suggestCutout: true,
			}, source));
		} catch (error) {
			if (!(error instanceof Review)) {
				throw error;
			}

			if (!(error instanceof MixedUnavailable)) {
				issues[choice.strategy] = error.message;
			}
		}
	}

	if (!isAuto) {
		// Keep display order separate from Auto's tie-breaking order.
		results.sort((a, b) => strategies.indexOf(a.report.strategy) - strategies.indexOf(b.report.strategy));
		return {results, issues, recommendation: undefined};
	}

	if (results.length === 0) {
		throw new Review([...new Set(Object.values(issues))].join(' '));
	}

	if (source.colors.length === 1) {
		const recommendation: Recommendation = {
			strategy: 'union', gapMode: undefined, confidence: 'high', reason: 'Only one paint is present.', scores: {union: 100},
		};
		return {results, issues, recommendation};
	}

	const {ranked, recommendation, analysis} = rankTreatments(source, p, results);
	return {
		results: ranked.map(item => item.candidate),
		issues,
		recommendation,
		analysis,
		ranked,
	};
}

function convertOne(
	xml: string,
	p: Profile,
	{
		title,
		strategy,
		color,
		suggestCutout = false,
		gap,
		gapMode,
	}: Options & {strategy: Strategy},
	source: Source,
) {
	if (strategy !== 'cutout' && color !== undefined) {
		throw new Error('--color applies only to cutout.');
	}

	if (strategy !== 'gap' && strategy !== 'mixed' && gap !== undefined) {
		throw new Error('--gap applies only to gap and mixed.');
	}

	if (strategy !== 'gap' && gapMode !== undefined) {
		throw new Error('--gap-mode applies only to gap.');
	}

	const decision: Decision = {strategy};
	if (strategy === 'cutout' && (color !== undefined || !suggestCutout)) {
		const chosen = Array.isArray(color) ? color : (color ? [color] : []);
		if (chosen.length === 0) {
			throw new Review('Select at least one paint to cut out.');
		}

		const paints = [
			...new Set(
				chosen.map(value =>
					source.colors.includes(value) ? value : paint(value),
				),
			),
		];
		// Preserve the single-color report format for existing callers.
		decision.color = paints.length === 1 ? paints[0] : paints;
	}

	if (strategy === 'gap') {
		gapMode ??= 'centered';
		if (gapMode !== 'centered' && gapMode !== 'layered') {
			throw new Error('Choose --gap-mode centered or layered.');
		}

		decision.gapMode = gapMode;
	}

	if (strategy === 'gap' || strategy === 'mixed') {
		const width = Number(gap ?? 0.5);
		if (
			!Number.isFinite(width)
			|| width <= 0
			|| width >= p.size - (2 * p.padding)
		) {
			throw new Error('Choose a positive --gap smaller than the drawing area.');
		}

		decision.gap = width;
	}

	return applyDecision(xml, p, source, {...decision, title: title ?? source.title});
}

function applyDecision(xml: string, p: Profile, source: Source, {title, ...decision}: Decision & {title: string}) {
	const {strategy} = decision;
	title = title.trim().replaceAll(/\s+/gu, ' ');
	if (p.requireTitle && !title) {
		throw new Review('Provide the correct icon name with --title.');
	}

	// Preserve exact path data when the source already meets the requested profile.
	if (
		strategy === 'union'
		&& source.parts.length === 1
		&& source.elements.path === 1
	) {
		let existing;
		try {
			existing = validate(xml, p);
		} catch {
			// Noncanonical inputs go through the normal conversion pipeline.
		}

		if (existing?.title === title) {
			return {
				output: xml,
				before: xml,
				png: compare(xml, xml).png,
				report: {
					...existing,
					...decision,
					unchanged: true,
					optimizationDifference: 0,
					alphaDifference: 0,
					colors: source.colors,
				},
			};
		}
	}

	// A nearly coincident stroke endpoint can leave a sliver that upsets
	// Skia's union. Retry on a coarser grid only after rejecting the first
	// output. Both passes must match the same independently rendered silhouette.
	const settings = {...decision, title};
	try {
		return exportIcon(source, p, settings, 5);
	} catch (error) {
		if (
			!(error instanceof OutputMismatch)
			|| strategy !== 'union'
			|| source.parts.every(part => part.stroke === 'none' || part.width === 0)
		) {
			throw error;
		}

		return exportIcon(source, p, settings, 4);
	}
}

class OutputMismatch extends Review {}

function exportIcon(
	source: Source,
	p: Profile,
	{title, ...decision}: Decision & {title: string},
	strokePrecision: number,
) {
	const {
		shape,
		originalFit,
		matrix: fit,
		color: removed,
		regions,
	} = geometry(source, p, decision, strokePrecision);
	if (regions) {
		decision.regions = regions;
	}

	if (removed !== undefined) {
		decision.color = removed;
	}

	const before = reference(source, originalFit, p.size);
	// Measure intentional changes against the source. Gate optimization separately
	// against the unrounded design when the strategy changes the silhouette.
	const design =
		decision.strategy === 'union'
			? (source.colors.some(key => source.translucent[key])
				? reference(source, originalFit, p.size, true)
				: before)
			: serialize(validPath(shape).matrix(fit).toString(), title, p);
	let reason = '';
	for (let {precision} = p; precision <= p.maxPrecision; precision++) {
		const path = validPath(shape).matrix(fit).abs().round(precision).toString();
		for (const d of new Set([compact(path, precision), path])) {
			const output = serialize(d, title, p);
			try {
				const report = validate(output, p);
				if (report.warning) {
					throw new Review(report.warning);
				}

				const {error, png} = compare(before, output);
				const optimizationDifference =
					design === before ? error : compare(design, output).error;
				if (optimizationDifference > 0.005) {
					throw new Review('Silhouette difference exceeds 0.5%.');
				}

				return {
					output,
					before,
					png,
					report: {
						...report,
						...decision,
						optimizationDifference,
						precision,
						alphaDifference: error,
						colors: source.colors,
					},
				};
			} catch (error) {
				reason = error instanceof Error ? error.message : String(error);
			}
		}
	}

	throw new OutputMismatch('No acceptable result within profile precision. ' + reason);
}
