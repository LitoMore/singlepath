import {svgPathBbox} from 'svg-path-bbox';
import type {
	Part,
	ClipPart,
	Source,
	Profile,
	Decision,
	Region,
	RegionDecision,
	Layer,
	GapMode,
} from './types.ts';
import {
	Path2D,
	PathOp,
	FillType,
	StrokeJoin,
	StrokeCap,
} from './runtime.ts';
import {transform, Review, validPath} from './input.ts';
import {bounds} from './profile.ts';
import {paintMap, suggestCutout} from './cutout.ts';
import {boundaries, overlapMap, overlapThreshold} from './boundaries.ts';
import {areas} from './winding.ts';

const caps: Record<string, StrokeCap> = {
	butt: StrokeCap.Butt,
	square: StrokeCap.Square,
	round: StrokeCap.Round,
};
const joins: Record<string, StrokeJoin> = {
	miter: StrokeJoin.Miter,
	bevel: StrokeJoin.Bevel,
	round: StrokeJoin.Round,
};

// PathKit can report a failed boolean operation or stroke even though the native canvas types always return a path.
function requirePath(shape: Path2D | undefined, message: string) {
	if (!shape) {
		throw new Review(message);
	}

	return shape;
}

function outlines(parts: Part[], strokePrecision: number) {
	const paths = [];
	for (const part of parts) {
		const {d, fill, rule, stroke, width, cap, join, miterLimit, chain} = part;
		if (fill !== 'none') {
			paths.push({
				d: transform(d, chain),
				rule,
				color: fill,
				clips: part.clips,
			});
		}

		if (stroke === 'none' || width === 0) {
			continue;
		}

		// Outline in local coordinates so non-uniform transforms also scale the pen.
		// Expand arcs before outlining. Skia can drop a conic segment where
		// a rounded stroke coincides with a curved clip.
		// Skia approximates offsets in local units. Give thin pens enough
		// resolution, then snap away floating-point seams before boolean ops.
		const scale = Math.min(4096, Math.max(64, 64 / width));
		const digits = Math.max(0, Math.min(12, strokePrecision - Math.floor(Math.log10(width))));
		const outline = new Path2D(validPath(d).unarc().scale(scale).toString()).stroke({
			width: width * scale,
			cap: caps[cap],
			join: joins[join],
			miterLimit,
		});
		requirePath(outline, 'Unable to outline this stroke.');

		paths.push({
			d: transform(validPath(outline.toSVGString()).scale(1 / scale).round(digits).toString(), chain),
			rule: 'nonzero',
			color: stroke,
			clips: part.clips,
		});
	}

	return paths;
}

function combine(a: Path2D, b: Path2D, op: PathOp = PathOp.Union) {
	// Skia mutates its receiver. Keep the source paths available for other operations.
	const result = new Path2D(a).op(b, op);
	return requirePath(result, 'Unable to combine the painted regions.');
}

function merge(shapes: Path2D[]) {
	let result = shapes[0];
	for (const shape of shapes.slice(1)) {
		result = combine(result, shape);
	}

	return result;
}

function connectedAreas(path: Path2D) {
	return areas(new Path2D(path).simplify().toSVGString());
}

function winding(path: Path2D) {
	return connectedAreas(path).map(part => part.d).join('');
}

// Walk from the top layer down. Later paint hides earlier paint even when the
// foreground becomes transparent in a cutout.
function regions(layers: Layer[]) {
	const visible = [];
	let covered = new Path2D();
	for (const {shape, color} of layers.toReversed()) {
		const piece = combine(shape, covered, PathOp.Difference);
		if (!piece.toSVGString()) {
			continue;
		}

		visible.push({color, shape: piece});
		covered = combine(covered, shape);
	}

	return visible;
}

function byColor(visible: Layer[]) {
	const colors = new Map<string, Path2D>();
	for (const {color, shape} of visible) {
		const existing = colors.get(color);
		colors.set(color, existing ? combine(existing, shape) : shape);
	}

	return colors;
}

function scalePath(path: Path2D, scale: number) {
	if (scale === 1) {
		return path;
	}

	return path.transform({
		a: scale, b: 0, c: 0, d: scale, e: 0, f: 0,
	});
}

function border(path: Path2D, width: number, scale = 1) {
	const stroke = scalePath(new Path2D(path), scale).stroke({
		width: width * scale,
		join: StrokeJoin.Miter,
		miterLimit: 4,
	});
	requirePath(stroke, 'Unable to outline a color boundary.');
	return scalePath(stroke, 1 / scale);
}

function separate(visible: Layer[], gap: number, fit: number, mode?: GapMode) {
	const width = gap / fit;
	// Skia approximates offsets in local units. Work at 1024 or more
	// units per output unit for three-decimal precision. A power of two
	// keeps shared edges aligned when scaling the native curves back.
	const scale = 2 ** Math.max(0, Math.ceil(Math.log2(1024 * fit)));
	const isLayered = mode === 'layered';
	const pieces = isLayered
		? visible
		: Array.from(byColor(visible), ([color, shape]) => ({color, shape}));
	const borders: Array<{color: string; outline: Path2D}> = [];
	if (!isLayered) {
		for (const {color, shape} of pieces) {
			borders.push({color, outline: border(shape, width, scale)});
		}
	}

	let result = new Path2D();
	let hasChanged = false;
	for (const {color, shape} of pieces) {
		let piece = shape;
		for (const {color: other, outline} of borders) {
			if (other !== color) {
				piece = combine(piece, outline, PathOp.Difference);
			}
		}

		if (!piece.toSVGString()) {
			throw new Review('Gap removes ' + color + '. Try a smaller --gap.');
		}

		if (combine(shape, piece, PathOp.Difference).toSVGString()) {
			hasChanged = true;
		}

		result = combine(result, piece);
		// Only lower layers receive this cut. Half a centered stroke lies
		// outside the original visible edge, so double it for the full gap.
		if (isLayered) {
			borders.push({color, outline: border(shape, 2 * width, scale)});
		}
	}

	if (!hasChanged) {
		throw new Review('No neighboring colors to separate.');
	}

	return winding(result);
}

// Siblings in a clipPath form a union. Each enclosing clip intersects
// that union with the painted area, after the pen has been outlined.
function clippedLayers(paths: ReturnType<typeof outlines>) {
	const cache = new Map<ClipPart[], Path2D>();
	function intersect(shape: Path2D, clips: ClipPart[][]): Path2D {
		for (const boundary of clips) {
			let mask = cache.get(boundary);
			if (!mask) {
				const shapes = boundary.map(({d, chain, rule, clips: innerClips}) =>
					intersect(pathShape(transform(d, chain), rule), innerClips),
				);
				mask = merge(shapes);
				cache.set(boundary, mask);
			}

			shape = combine(shape, mask, PathOp.Intersect);
		}

		return shape;
	}

	function pathShape(d: string, rule: string) {
		const path = new Path2D(d);
		if (rule === 'evenodd') {
			path.setFillType(FillType.EvenOdd);
		}

		return path;
	}

	const layers = [];
	for (const {d, rule, color, clips} of paths) {
		const shape = intersect(pathShape(d, rule), clips);
		if (clips.length === 0 || shape.toSVGString()) {
			layers.push({shape, color});
		}
	}

	if (layers.length === 0) {
		throw new Review('Clipping removed all painted geometry.');
	}

	return layers;
}

export function analyzePaints(source: Source) {
	const layers = clippedLayers(outlines(source.parts, 5));
	const visible = regions(layers);
	const silhouette = merge(visible.map(layer => layer.shape));
	const box = bounds(silhouette.toSVGString());
	const map = paintMap(visible, box, new Set(visible.map(layer => layer.color)));
	// Separate original paint masks retain overlap hidden by the top layer.
	const original = byColor(layers);
	const masks = Array.from(original.values(), shape => shape.toSVGString());

	// The guide draws the curves before native paths are released. Keep this
	// extra geometry work out of ordinary conversions and scoring.
	function diagram(contacts: Array<[number, number]>) {
		const visiblePaints = byColor(visible);
		const width = 5 * Math.max(box.w, box.h) / (map.size - 4);
		const strokes = map.paints.map(paint => border(visiblePaints.get(paint)!, width));
		const shared = contacts.map(([a, b]) => combine(strokes[a], strokes[b], PathOp.Intersect));
		const overlaps = [];
		let covered: Path2D | undefined;
		for (const shape of original.values()) {
			if (covered) {
				overlaps.push(combine(shape, covered, PathOp.Intersect));
				covered = combine(covered, shape);
			} else {
				covered = shape;
			}
		}

		return {
			matrix: map.matrix,
			width,
			outline: winding(silhouette),
			overlap: overlaps.length > 0 ? winding(merge(overlaps)) : '',
			seams: shared.length > 0 ? winding(merge(shared)) : '',
			regions: map.paints.map(paint => winding(visiblePaints.get(paint)!)),
			layers: layers.filter(({color}) => visiblePaints.has(color)).map(({color, shape}) => ({paint: map.paints.indexOf(color), d: winding(shape)})),
		};
	}

	return {...map, masks, diagram};
}

export class MixedUnavailable extends Review {}

// The union provides exact connected components, including holes and islands.
// Keep native layers intact unless a single path could span several components.
function components(union: ReturnType<typeof areas>, layers: Layer[]) {
	const groups = union.map(({d}) => ({
		d, box: bounds(d), mask: new Path2D(d), layers: [] as Layer[],
	}));
	function assignLayer(layer: Layer) {
		const path = layer.shape.toSVGString();
		if (!path) {
			return;
		}

		const [left, top, right, bottom] = svgPathBbox(path);
		if (left === right || top === bottom) {
			return;
		}

		const matches = groups.filter(({box: b}) =>
			b.x < right && left < b.x + b.w && b.y < bottom && top < b.y + b.h,
		);
		// Areas are largest first. Check the smaller islands before the
		// enclosing component. If none match, keep the original curves
		// instead of intersecting them with a rounded copy of themselves.
		let hasMatch = false;
		for (let i = matches.length - 1; i >= 0; i--) {
			const group = matches[i];
			if (!hasMatch && i === 0) {
				group.layers.push(layer);
				return;
			}

			const shape = combine(layer.shape, group.mask, PathOp.Intersect);
			if (!shape.toSVGString()) {
				continue;
			}

			group.layers.push({shape, color: layer.color});
			hasMatch = true;
		}
	}

	for (const layer of layers) {
		assignLayer(layer);
	}

	return groups;
}

function describe(group: ReturnType<typeof components>[number], visible: Layer[]): Region {
	const {x, y, w, h} = group.box;
	return {
		box: {
			x, y, w, h,
		}, paints: [...new Set(visible.map(layer => layer.color))],
	};
}

export function describeRegions(source: Source) {
	const layers = clippedLayers(outlines(source.parts, 5));
	const union = connectedAreas(merge(layers.map(layer => layer.shape)));
	return components(union, layers).map(group => ({...describe(group, regions(group.layers)), d: group.d}));
}

function localDecision(source: Source, group: ReturnType<typeof components>[number], visible: Layer[]): RegionDecision {
	const region = describe(group, visible);
	const colors = new Set(region.paints);
	if (colors.size < 2) {
		return {...region, strategy: 'union'};
	}

	// Paint the clipped layers in source order. Rasterizing the subtracted
	// pieces separately can leave transparent seams along shared curves.
	const stack = group.layers.filter(layer => colors.has(layer.color)).map(({shape, color}) => ({
		shape: new Path2D(shape).simplify(), color,
	}));
	const map = paintMap(stack, group.box, colors);
	const {seams, outline, pairs} = boundaries(source, map);
	if (seams.length === 0) {
		return {...region, strategy: 'union'};
	}

	// Collect all enclosed details before deciding which edges need space.
	const edges = [];
	const removed = new Set<number>();
	for (const pair of pairs.values()) {
		if (!pair.visible) {
			continue;
		}

		edges.push(pair);
		const {a, b} = pair;
		const isInsideA = outline[a] === 0;
		const isInsideB = outline[b] === 0;
		if (isInsideA !== isInsideB) {
			removed.add(isInsideA ? a : b);
		}
	}

	// Keep adjacent interior shapes distinct. Ignore tiny contacts (less
	// than one pixel at 24 px), such as the join between a nose and mouth.
	const conflicts = edges.filter(({a, b, length}) => removed.has(a) && removed.has(b) && length * 24 >= map.size - 4);
	for (const {a, b} of conflicts) {
		removed.delete(a);
		removed.delete(b);
	}

	const color = map.paints.filter((_, i) => removed.has(i + 1));
	if (edges.every(({a, b}) => removed.has(a) || removed.has(b))) {
		return {...region, strategy: 'cutout', color};
	}

	const retained = group.layers.filter(layer => !color.includes(layer.color));
	const masks = Array.from(byColor(retained).values(), shape => shape.toSVGString());
	const gapMode = overlapMap({...map, masks}) > overlapThreshold ? 'layered' : 'centered';
	return color.length > 0
		? {
			...region, strategy: 'mixed', color, gapMode,
		}
		: {...region, strategy: 'gap', gapMode};
}

function cutout(visible: Layer[], removed: Set<string>) {
	// Re-parsing the serialized union before subtraction can leave
	// hairlines along a shared curved clip.
	return winding(merge(visible.filter(layer => !removed.has(layer.color)).map(layer => layer.shape)));
}

function mixed(source: Source, groups: ReturnType<typeof components>, fit: number, {regions: edits, gap = 0.5}: Decision) {
	if (edits && groups.length !== edits.length) {
		throw new Review('The plan no longer matches the connected regions.');
	}

	const plans = groups.map((group, index) => {
		const visible = regions(group.layers);
		const edit = edits?.[index];
		if (edit) {
			const {box, paints} = describe(group, visible);
			if (box.x !== edit.box.x || box.y !== edit.box.y || box.w !== edit.box.w || box.h !== edit.box.h
				|| paints.length !== edit.paints.length || paints.some((key, i) => key !== edit.paints[i])) {
				throw new Review('Region ' + index + ' changed. Run analyze again.');
			}
		}

		const decision = edit ?? localDecision(source, group, visible);
		return {group, visible, decision};
	});

	// Detached single-paint decorations need no treatment. Do not add a
	// redundant candidate when every multicolor region has the same plan.
	const choices = new Set(plans.filter(({decision}) => decision.paints.length > 1)
		.map(({decision}) => decision.strategy === 'gap' ? decision.gapMode : decision.strategy));
	if (!edits && choices.size < 2 && !choices.has('mixed')) {
		throw new MixedUnavailable('Mixed needs different treatments or gap placements.');
	}

	const shape = plans.map(({group, visible, decision}) => {
		if (decision.strategy === 'cutout') {
			return cutout(visible, new Set(decision.color));
		}

		if (decision.strategy === 'union') {
			return group.d;
		}

		const width = decision.gap ?? gap;
		if (decision.strategy === 'gap') {
			return separate(visible, width, fit, decision.gapMode);
		}

		// A cut can isolate a highlight. Keep gaps on the remaining shared
		// boundaries so that a wider gap cannot reach across the opening.
		const kept = visible.filter(layer => !decision.color.includes(layer.color));
		const parts = connectedAreas(merge(kept.map(layer => layer.shape)));
		return components(parts, kept).map(({d, layers}) =>
			new Set(layers.map(layer => layer.color)).size < 2 ? d : separate(layers, width, fit, decision.gapMode),
		).join('');
	}).join('');
	return {shape, decisions: plans.map(plan => plan.decision)};
}

export function geometry(
	source: Source,
	p: Profile,
	decision: Decision,
	strokePrecision = 5,
) {
	const {strategy, gap = 0.5, gapMode} = decision;
	let {color} = decision;
	const paths = outlines(source.parts, strokePrecision);
	const layers = clippedLayers(paths);
	const canUseOriginal =
		strategy !== 'mixed'
		&& paths.length === 1
		&& source.parts.every(part => part.stroke === 'none' || part.width === 0)
		&& paths[0].rule === 'nonzero'
		&& paths[0].clips.length === 0;
	const parts = canUseOriginal ? [] : connectedAreas(merge(layers.map(l => l.shape)));
	const union = canUseOriginal ? paths[0].d : parts.map(part => part.d).join('');
	if (!union) {
		throw new Review('No visible fill after clipping.');
	}

	const box = bounds(union);
	const [x, y, w, h] = source.viewBox;
	const epsilon = (Math.max(w, h) * 0.001) / p.size;
	if (
		box.x < x - epsilon
		|| box.y < y - epsilon
		|| box.x + box.w > x + w + epsilon
		|| box.y + box.h > y + h + epsilon
	) {
		throw new Review(
			'Artwork extends beyond the viewBox. Resolve clipping before fitting.',
		);
	}

	const target = p.size - (2 * p.padding);
	function fit(b: ReturnType<typeof bounds>) {
		const scale = target / Math.max(b.w, b.h);
		return [
			scale,
			0,
			0,
			scale,
			(p.size / 2) - (b.cx * scale),
			(p.size / 2) - (b.cy * scale),
		];
	}

	const originalFit = fit(box);
	let shape = union;
	let decisions: RegionDecision[] | undefined;
	if (strategy === 'mixed') {
		({shape, decisions} = mixed(source, components(parts, layers), originalFit[0], decision));
	} else if (strategy !== 'union') {
		const visible = regions(layers);
		const visibleColors = new Set(visible.map(layer => layer.color));
		if (visibleColors.size < 2) {
			throw new Review('This strategy needs at least two visible colors.');
		}

		if (strategy === 'cutout') {
			if (color === undefined) {
				const proposed = new Set(
					suggestCutout(paintMap(visible, box, visibleColors), source.gradients),
				);
				const ordered = source.colors.filter(paint => proposed.has(paint));
				color = ordered.length === 1 ? ordered[0] : ordered;
			}

			const removed = new Set(Array.isArray(color) ? color : [color]);
			for (const paint of removed) {
				if (!visibleColors.has(paint)) {
					throw new Review(
						'No visible region matches ' + paint + '. Check inspect output.',
					);
				}
			}

			if (removed.size === visibleColors.size) {
				throw new Review('Leave at least one visible paint unselected.');
			}

			shape = cutout(visible, removed);
		} else {
			shape = separate(visible, gap, originalFit[0], gapMode);
		}
	}

	if (!shape) {
		throw new Review('No visible shape after ' + strategy + '.');
	}

	const matrix = shape === union ? originalFit : fit(bounds(shape));
	return {
		shape,
		originalFit,
		matrix,
		color,
		regions: decisions,
	};
}
