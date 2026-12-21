import type {ReactNode} from 'react';
import {limits} from '../../scripts/area-order.ts';
import {
	degrees,
	format,
	percent,
	type Measurements,
	type Step,
} from './sorting-example.ts';

function Stat({label, children, pass}: {label: string; children: ReactNode; pass?: boolean}) {
	return (
		<div className='sortStat'>
			<span>{label}</span>
			<strong data-pass={pass}>
				{children}
				{pass === undefined ? '' : (pass ? ' ✓' : ' ✕')}
			</strong>
		</div>
	);
}

function formula(expression: string, result: string) {
	return (
		<div className='sortFormula'>
			<strong>{expression}</strong>
			<span>{result}</span>
		</div>
	);
}

const rate = (n: number) => Math.round(n * 100) + '%';
type Props = {data: Measurements; step: Step; raw: boolean; compare: (isRaw: boolean) => void};
export function SortingNotes({data, step, raw, compare}: Props) {
	const {parts, selected: p, ordered, decision, point, current, next, gap, ring, area, dx, dy} = data;
	const {cx, cy, rim, core, pitch, nearest, radius, center, radiusError, gapError, aligned, regular} = ring;
	const n = parts.length;
	const m = rim.length;
	switch (step) {
		case 'Centroids': {
			return (
				<>
					<h3>Find each balance point</h3>
					<p>
						Imagine cutting each area out of paper. The point where it balances on a pin is its centroid.
						Select a shape to inspect it.
					</p>
					{formula(
						'P = (' + format(p.x) + ', ' + format(p.y) + ')',
						'From the top left, move ' + format(p.x) + ' right and ' + format(p.y) + ' down.',
					)}
					<Stat label={'Area of shape ' + (p.id + 1)}>{format(area)} units²</Stat>
					<Stat label='Outline samples'>{data.samples.length}</Stat>
					<Stat label='Separate areas'>{n}</Stat>
				</>
			);
		}

		case 'Center': {
			return (
				<>
					<h3>Find the layout center</h3>
					<p>
						Average the x and y coordinates separately. Each centroid gets one vote, so a large shape has
						the same influence as a small one.
					</p>
					{formula('C = (Σxᵢ / n, Σyᵢ / n)', `(${format(cx * n)} / ${n}, ${format(cy * n)} / ${n})`)}
					<Stat label='Centroids'>{n}</Stat>
					<Stat label='Center C'>
						({format(cx)}, {format(cy)})
					</Stat>
					<small>Moving one dot down by 1 moves the center down by 1/{n}.</small>
				</>
			);
		}

		case 'Radii': {
			return (
				<>
					<h3>Do the points form a ring?</h3>
					<p>
						Measure the distance from C to each centroid. Set aside points near the center before averaging
						the outer radii.
					</p>
					{formula('r = √(Δx² + Δy²)', `√((${format(dx)})² + (${format(dy)})²) ≈ ${format(point.radius)}`)}
					<Stat label={'Area ' + (p.id + 1)}>
						{format(point.radius)} · {point.radius < center ? 'Center' : 'Outer'}
					</Stat>
					<Stat label='Center cutoff'>r &lt; {format(center)}</Stat>
					<Stat label='Mean outer radius'>{format(radius)}</Stat>
					<small>The blue band spans ±{rate(limits.radius)} of the mean outer radius.</small>
				</>
			);
		}

		case 'Angles': {
			return (
				<>
					<h3>Measure the gaps</h3>
					<p>
						Start at 12 o’clock and measure clockwise. Compare each pair of neighbors, including the last
						point and the first.
					</p>
					{formula(
						'θ = atan2(x − Cₓ, Cᵧ − y)',
						`atan2(${format(current.part.x - cx)}, ${format(cy - current.part.y)}) ≈ ${degrees(current.angle)}`,
					)}
					<Stat label='Adjacent angles'>
						{degrees(current.angle)} → {degrees(next.angle)}
					</Stat>
					<Stat label='Actual gap'>{degrees(gap)}</Stat>
					<Stat label='Ideal gap'>
						360° / {m} = {degrees(pitch)}
					</Stat>
					<small>
						{current === point
							? 'SVG y increases downward. Subtract y from Cᵧ to measure from the top.'
							: 'The center has no direction. The highlighted pair starts at the top.'}
					</small>
				</>
			);
		}

		case 'Check': {
			return (
				<>
					<h3>Should Auto go clockwise?</h3>
					<p>
						{regular
							? 'All checks pass. The outer points are close enough to a circle and evenly spaced.'
							: (aligned
								? 'The red line marks a radius outside the blue band. One failed check is enough to switch to rows.'
								: 'Four diagonal points look like a grid, even with equal radii and angles. A four-point ring needs a point near the top.')}
					</p>
					<Stat label='Outer ≥ 4, center ≤ 1' pass={m >= 4 && core.length <= 1}>
						{m} outer, {core.length} center
					</Stat>
					<Stat label={'Radius error ≤ ' + rate(limits.radius)} pass={radiusError <= limits.radius}>
						{percent(radiusError)}
					</Stat>
					<Stat label={'Gap error ≤ ' + rate(limits.gap)} pass={gapError <= limits.gap}>
						{percent(gapError)}
					</Stat>
					{m === 4 && (
						<Stat label={'Nearest to top ≤ ' + degrees(pitch * limits.alignment)} pass={aligned}>
							{degrees(nearest)}
						</Stat>
					)}
					{formula(
						decision,
						regular
							? 'Start near 12 o’clock and follow the ring.'
							: 'Read left to right, then move down a row.',
					)}
				</>
			);
		}

		case 'Order': {
			return (
				<>
					<h3>Number the areas</h3>
					<p>
						{raw
							? 'The splitter processes large outlines first to identify holes. Tiny differences in area can scatter the numbers.'
							: (regular
								? 'Start closest to 12 o’clock and follow the ring clockwise. '
								+ (core.length > 0
									? 'Number the center last.'
									: 'If two points nearly tie, prefer the one on the right.')
								: 'Start a row at the highest remaining point. Read across from left to right, then start the next row.')}
					</p>
					{formula(
						raw ? 'Split order' : decision,
						raw
							? 'The internal order before Auto runs.'
							: (regular
								? `First centroid at (${format(ordered[0].x)}, ${format(ordered[0].y)}).`
								: `Each row spans ${rate(limits.row)} of its first shape’s height.`),
					)}
					<Stat label='Selected area'>
						Split {p.id + 1} → Auto {ordered.indexOf(p) + 1}
					</Stat>
					<div className='modes' role='group' aria-label='Compare orders'>
						<button
							aria-pressed={raw}
							onClick={() => {
								compare(true);
							}}
						>
							Split order
						</button>
						<button
							aria-pressed={!raw}
							onClick={() => {
								compare(false);
							}}
						>
							Auto
						</button>
					</div>
					<small>Switch orders to see how the same palette travels across the shapes.</small>
				</>
			);
		}
	}
}

export function MathNotes({data}: {data: Measurements}) {
	const {area, cross, mx, my, selected: p} = data;
	const [a, b] = data.samples;
	return (
		<>
			<h3>Centroid of area {p.id + 1}</h3>
			<p>
				Split each Bézier curve into 12 straight edges. Join each edge to the origin to make a triangle. Its
				signed double area is the cross product of its endpoints.
			</p>
			{formula(
				'sᵢ = xᵢ yᵢ₊₁ − xᵢ₊₁ yᵢ',
				`First edge ≈ ${format(a.x)} × ${format(b.y)} − ${format(b.x)} × ${format(a.y)} ≈ ${format(cross)}`,
			)}
			<p>
				Close the outline and add all {data.samples.length} contributions. Opposite signs cancel. Holes
				subtract from the filled area.
			</p>
			{formula('A = Σsᵢ / 2', format(2 * area) + ' / 2 ≈ ' + format(area))}
			<p>
				Weight each triangle’s centroid by its signed area. The triangle centroid is (Vᵢ + Vᵢ₊₁) / 3, so the
				denominator is 6A.
			</p>
			{formula(
				'P = Σ[(Vᵢ + Vᵢ₊₁)sᵢ] / (6A)',
				`(${format(mx)}, ${format(my)}) / ${format(6 * area)} ≈ (${format(p.x)}, ${format(p.y)})`,
			)}
			<h3>Shapes inside holes</h3>
			<p>
				Number the frame first. Order its occupied holes using each hole’s own contour for the centroid and height.
				Then sort the shapes inside each hole as a separate group. Each group has its own center and Auto decision.
				Finish one hole before moving to the next.
			</p>
			<h3>Testing the ring</h3>
			<p>
				Points closer than {rate(limits.center)} of the mean radius count as central. Compute the mean
				radius again using only the outer points. Compare their radii to this mean and their gaps to 360°
				divided by the outer count.
			</p>
			{formula(
				'Error = |measured / expected − 1|',
				`Maximum radius error ${percent(data.ring.radiusError)} · Maximum gap error ${percent(data.ring.gapError)}`,
			)}
			<p>
				Convert radians to degrees by multiplying by 180 / π. Add 360° to negative angles and to gaps that
				cross zero.
			</p>
			<p>
				These limits are heuristics. Four outer points need one within {rate(limits.alignment)} of an ideal
				gap from the top. For a near tie within {rate(limits.tie)} of a gap, the point on the right wins.
			</p>
			<h3>Reading by row</h3>
			<p>
				Group points within {rate(limits.row)} of the topmost shape’s height below its centroid. Sort each
				row by x.
			</p>
			<small>Measurements use SVG units on a 24 × 24 canvas. Displayed values are rounded.</small>
		</>
	);
}
