import {Review} from './input.ts';
import {
	strategies,
	type Decision,
	type Plan,
	type PlanRegion,
	type Profile,
	type Region,
} from './types.ts';

// Detect stale edits across JSON round trips with a portable checksum.
// Only treatment settings and the title can change between analysis and export.
function sourceKey(xml: string, p: Profile, strategy: Plan['strategy'], regions: Region[]) {
	const layout = regions.map(({box, paints}) => [box.x, box.y, box.w, box.h, paints]);
	const data = JSON.stringify([xml, p.size, p.padding, p.precision, p.maxPrecision, p.requireTitle, p.encodeUnicode, p.fit, p.allowExponent, strategy, layout]);
	let hash = 2_166_136_261;
	for (const character of data) {
		// eslint-disable-next-line no-bitwise
		hash = Math.imul(hash ^ character.codePointAt(0)!, 16_777_619);
	}

	return (hash + 2_147_483_648).toString(36);
}

export function createPlan(xml: string, profile: Profile, layout: Region[], report: Decision & {title: string}): Plan {
	const {strategy, gap, gapMode, color} = report;
	const removed = new Set(Array.isArray(color) ? color : [color]);
	const regions = layout.map((region, id): PlanRegion => {
		const {box, paints} = region;
		const base = {id, box, paints};
		const local = report.regions?.[id];
		if (local) {
			return 'gapMode' in local ? {id, ...local, gap: gap!} : {id, ...local};
		}

		if (strategy === 'gap' && paints.length > 1) {
			return {
				...base, strategy, gap: gap!, gapMode: gapMode!,
			};
		}

		const selected = paints.filter(paint => removed.has(paint));
		return selected.length > 0 ? {...base, strategy: 'cutout', color: selected} : {...base, strategy: 'union'};
	});
	return {
		source: sourceKey(xml, profile, strategy, regions), strategy, title: report.title, regions,
	};
}

function checkRegion(region: PlanRegion, profile: Profile): PlanRegion {
	const {id, box, paints, strategy} = region;
	const base = {id, box: {...box}, paints: [...paints]};
	if (strategy === 'union') {
		return {...base, strategy};
	}

	let color: string[] = [];
	if (strategy === 'cutout' || strategy === 'mixed') {
		if (!Array.isArray(region.color) || region.color.length === 0 || region.color.some(key => !paints.includes(key))) {
			throw new Review('Choose visible paints to cut out in region ' + id + '.');
		}

		color = [...new Set(region.color)];
		if (color.length >= paints.length) {
			throw new Review('Cutout must leave a paint in region ' + id + '.');
		}

		if (strategy === 'cutout') {
			return {...base, strategy, color};
		}
	}

	if ((strategy !== 'gap' && strategy !== 'mixed') || paints.length - color.length < 2 || !['centered', 'layered'].includes(region.gapMode)) {
		throw new Review('Invalid treatment or gap placement in region ' + region.id + '.');
	}

	if (!Number.isFinite(region.gap) || region.gap <= 0 || region.gap >= profile.size - (2 * profile.padding)) {
		throw new Review('Choose a positive gap smaller than the drawing area in region ' + region.id + '.');
	}

	const settings = {...base, gap: region.gap, gapMode: region.gapMode};
	return strategy === 'mixed' ? {...settings, strategy, color} : {...settings, strategy};
}

// Retain the original whole-icon paths (including the canonical SVG fast path)
// when the edits can be expressed as one global operation.
function decisionFor(regions: PlanRegion[], original: Plan['strategy']): Decision {
	const active = regions.filter(region => region.strategy !== 'union');
	if (active.length === 0) {
		return {strategy: 'union'};
	}

	const first = active[0];
	if (first.strategy === 'gap' && regions.every(region => (original === 'gap' && region.paints.length === 1)
		|| (region.strategy === 'gap' && region.gapMode === first.gapMode && region.gap === first.gap))) {
		return {strategy: 'gap', gapMode: first.gapMode, gap: first.gap};
	}

	if ((original === 'cutout' || active.length === regions.length) && active.every(region => region.strategy === 'cutout')) {
		const removed = new Set(active.flatMap(region => region.color));
		if (regions.every(region => region.paints.every(key => removed.has(key) === (region.strategy === 'cutout' && region.color.includes(key))))) {
			const color = [...removed];
			return {strategy: 'cutout', color: color.length === 1 ? color[0] : color};
		}
	}

	const widths = new Set(regions.flatMap(region => 'gapMode' in region ? [region.gap] : []));
	return {strategy: 'mixed', ...(widths.size === 1 && {gap: [...widths][0]})};
}

export function readPlan(xml: string, profile: Profile, plan: Plan): Decision {
	if (plan === null || !strategies.includes(plan.strategy) || typeof plan.title !== 'string' || !Array.isArray(plan.regions) || plan.regions.length === 0) {
		throw new Review('Invalid plan. Run analyze again.');
	}

	for (const region of plan.regions) {
		if (region?.box === undefined || region.box === null || !Array.isArray(region.paints) || !Number.isSafeInteger(region.id)) {
			throw new Review('Invalid plan region. Run analyze again.');
		}
	}

	const ordered = plan.regions.toSorted((a, b) => a.id - b.id);
	if (ordered.some((region, id) => region.id !== id) || plan.source !== sourceKey(xml, profile, plan.strategy, ordered)) {
		throw new Review('Plan does not match the SVG, profile or region layout. Run analyze again.');
	}

	const regions = ordered.map(region => checkRegion(region, profile));
	return {...decisionFor(regions, plan.strategy), regions};
}
