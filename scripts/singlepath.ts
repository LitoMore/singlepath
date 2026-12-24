#!/usr/bin/env node
import process from 'node:process';
import {parseArgs} from 'node:util';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {PNG} from 'pngjs';
import {inspect, Review} from './input.ts';
import {loadProfile, validate} from './profile.ts';
import {analyze, convert} from './convert.ts';
import {candidates} from './candidates.ts';
import {strategies, type Options, type Plan} from './types.ts';

const help = `singlepath inspect SOURCE.svg
singlepath analyze SOURCE.svg [--profile NAME|FILE] [--title TEXT] [--gap WIDTH] [-o PLAN.json]
singlepath convert SOURCE.svg [--profile NAME|FILE] [--title TEXT]
                              [--strategy auto|${strategies.join('|')}] [--color COLOR] [--gap WIDTH]
                              [--gap-mode centered|layered] [-o OUTPUT.svg] [--preview REVIEW.png]
singlepath convert SOURCE.svg --plan PLAN.json [--profile NAME|FILE] [--title TEXT]
                              [-o OUTPUT.svg] [--preview REVIEW.png]
singlepath candidates SOURCE.svg -o NEW_DIR [--profile NAME|FILE] [--title TEXT]
                                 [--color COLOR] [--gap WIDTH] [--gap-mode centered|layered]
singlepath validate OUTPUT.svg [--profile NAME|FILE]

Profiles include generic (default), compact and simple-icons.
Without -o, convert writes SVG to stdout and the report to stderr.
Convert defaults to --strategy auto and reports the selected strategy and confidence.
Analyze writes an editable JSON plan. Use --plan to apply it to the same SVG and profile.
Mixed combines cutouts and gaps in one region or uses different treatments across regions.
Use --gap to set their shared width. Mixed chooses its own paints and placements.
--monochrome aliases --strategy union. Repeat --color to cut out multiple paints.
Use paint keys from inspect, including opacity levels such as currentColor@0.2.
Gap separates different paints by 0.5 output units by default.
Centered splits the gap equally. Layered cuts only the paint underneath.
Auto compares both placements. --strategy gap defaults to centered.
Candidates uses outline and color similarity for Cutout. Use --color to override.
Exit codes are 0 for success, 1 for invalid input or failure, 2 for review.`;

function main() {
	const {values, positionals} = parseArgs({
		allowPositionals: true,
		options: {
			help: {type: 'boolean', short: 'h'},
			profile: {type: 'string'},
			plan: {type: 'string'},
			title: {type: 'string'},
			output: {type: 'string', short: 'o'},
			preview: {type: 'string'},
			monochrome: {type: 'boolean'},
			strategy: {type: 'string'},
			color: {type: 'string', multiple: true},
			gap: {type: 'string'},
			'gap-mode': {type: 'string'},
		},
	});
	if (values.help === true || process.argv.length === 2) {
		console.log(help);
		return;
	}

	const [command, input] = positionals;
	if (
		positionals.length !== 2
		|| !['inspect', 'analyze', 'convert', 'validate', 'candidates'].includes(command)
	) {
		throw new Error(help);
	}

	for (const key of Object.keys(values)) {
		if (
			(command === 'analyze' && ['title', 'profile', 'output', 'gap'].includes(key))
			|| (command === 'candidates' && ['title', 'profile', 'output', 'color', 'gap', 'gap-mode'].includes(key))
		) {
			continue;
		}

		if (
			command !== 'convert'
			&& !(command === 'validate' && key === 'profile')
		) {
			throw new Error('Unexpected --' + key + ' for ' + command);
		}
	}

	const xml = readFileSync(input, 'utf8');
	if (command === 'inspect') {
		const {parts, ...summary} = inspect(xml);
		const isReviewRequired = summary.colors.length > 1;
		console.log(
			JSON.stringify({
				status: isReviewRequired ? 'needs-review' : 'ready',
				...summary,
				strokes: parts.filter(p => p.stroke !== 'none' && p.width > 0).length,
				...(isReviewRequired && {
					reason:
						'Multiple paints detected. Run convert to select a strategy automatically or candidates to compare drafts.',
				}),
			}),
		);
		if (isReviewRequired) {
			process.exitCode = 2;
		}

		return;
	}

	const profile = loadProfile(values.profile);
	const {plan: planPath, ...flags} = values;
	const options: Options & {output?: string} = {...flags, gapMode: values['gap-mode']};
	if (command === 'candidates') {
		const report = candidates(xml, profile, options);
		console.log(JSON.stringify(report));
		if (report.skipped.length > 0) {
			process.exitCode = 2;
		}

		return;
	}

	if (command === 'validate') {
		console.log(JSON.stringify({status: 'valid', ...validate(xml, profile)}));
		return;
	}

	const destinations = new Set<string>();
	for (const file of [values.output, values.preview]) {
		if (file === undefined) {
			continue;
		}

		if (!file || existsSync(file) || destinations.has(resolve(file))) {
			throw new Error(
				'Use a new, distinct output path for each file. Received ' + file,
			);
		}

		destinations.add(resolve(file));
	}

	if (command === 'analyze') {
		const plan = analyze(xml, profile, {
			...(values.title !== undefined && {title: values.title}),
			...(values.gap !== undefined && {gap: Number(values.gap)}),
		});
		const json = JSON.stringify(plan, null, 2) + '\n';
		if (values.output) {
			writeFileSync(values.output, json, {flag: 'wx'});
		} else {
			process.stdout.write(json);
		}

		return;
	}

	if (planPath !== undefined) {
		options.plan = JSON.parse(readFileSync(planPath, 'utf8')) as Plan;
	}

	const {output, png, report} = convert(xml, profile, options);
	if (values.preview) {
		writeFileSync(values.preview, PNG.sync.write(png), {flag: 'wx'});
	}

	if (values.output) {
		writeFileSync(values.output, output, {flag: 'wx'});
	} else {
		process.stdout.write(output);
	}

	const log = values.output ? console.log : console.error;
	log(
		JSON.stringify({
			status: 'converted',
			...report,
			output: values.output,
			preview: values.preview,
		}),
	);
}

try {
	main();
} catch (error) {
	const isReviewRequired = error instanceof Review;
	console.error(
		JSON.stringify({
			status: isReviewRequired ? 'needs-review' : 'error',
			reason: error instanceof Error ? error.message : String(error),
		}),
	);
	process.exitCode = isReviewRequired ? 2 : 1;
}
