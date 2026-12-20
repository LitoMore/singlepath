import type {CSSProperties} from 'react';
import {limits, type Area} from '../../scripts/area-order.ts';
import {
	degrees,
	format,
	type Measurements,
	type Step,
} from './sorting-example.ts';

const colors = [
	'#f45048',
	'#fe802c',
	'#f8ae1c',
	'#ebc223',
	'#8dbe39',
	'#2eb980',
	'#11aaa9',
	'#2594e3',
	'#4a68df',
	'#854be1',
	'#c244c2',
	'#ed4080',
];
const ticks = [0, 6, 12, 18, 24];
const xy = ({x, y}: {x: number; y: number}) => x + ' ' + y;
function tag(x: number, y: number, text: string) {
	const width = (text.length * 0.58) + 1.05;
	return (
		<g transform={`translate(${x} ${y})`} className='sortTag'>
			<rect x={-width / 2} y={-0.82} width={width} height={1.64} rx={0.4} />
			<text>{text}</text>
		</g>
	);
}

function Angles({data}: {data: Measurements}) {
	const {
		ring: {cx, cy},
		current,
		next,
		gap,
	} = data;
	const r = Math.min(current.radius, next.radius) * 0.58;
	const at = (angle: number, radius: number) => ({
		x: cx + (Math.sin(angle) * radius),
		y: cy - (Math.cos(angle) * radius),
	});
	const a = at(current.angle, r);
	const b = at(next.angle, r);
	const mid = at(current.angle + (gap / 2), r + 1.45);
	const arc = `M${xy(a)} A${r} ${r} 0 0 1 ${xy(b)}`;
	return (
		<>
			<path className='sortDash' d={`M${cx} 0V${cy}`} />
			{tag(cx, -1.2, '0°')}
			<path d={`${arc} L${cx} ${cy}Z`} fill='var(--accent)' opacity='.16' />
			<path
				className='sortDraw'
				pathLength={1}
				d={`M${xy(current.part)} L${cx} ${cy} L${xy(next.part)} ${arc}`}
			/>
			<g className='sortReveal'>{tag(mid.x, mid.y, degrees(gap))}</g>
		</>
	);
}

function Guides({data, step}: {data: Measurements; step: Step}) {
	const {
		selected: p,
		ring: {cx, cy, center, radius, rim},
		samples,
		point,
		parts,
	} = data;
	switch (step) {
		case 'Centroids': {
			return (
				<>
					<polygon className='sortDraw' points={samples.map(sample => xy(sample)).join(' ')} pathLength={1} />
					{samples.map((s, i) => (
						<circle
							key={i}
							cx={s.x}
							cy={s.y}
							r={0.115}
							className='sortPoint sortAppear'
							style={delay(i, samples.length)}
						/>
					))}
					<g className='sortReveal'>
						<path className='sortDash' d={`M0 ${p.y}H${p.x}V0`} />
						{tag(p.x, -1.2, format(p.x))}
						{tag(-2.05, p.y, format(p.y))}
					</g>
				</>
			);
		}

		case 'Center': {
			return (
				<>
					{parts.map(a => (
						<g key={a.id}>
							<line x1={a.x} y1={a.y} x2={cx} y2={cy} className='sortDash' />
							<circle
								cx={a.x}
								cy={a.y}
								r={0.32}
								fill='var(--accent)'
								style={{'--x': cx - a.x, '--y': cy - a.y} as CSSProperties}
								className='sortMove'
							/>
						</g>
					))}
					<g className='sortReveal'>{tag(cx, cy + 2.3, `C (${format(cx)}, ${format(cy)})`)}</g>
				</>
			);
		}

		case 'Angles': {
			return <Angles data={data} />;
		}

		case 'Radii':
		case 'Check': {
			return (
				<>
					<circle
						cx={cx}
						cy={cy}
						r={radius}
						fill='none'
						stroke='var(--accent)'
						strokeWidth={2 * radius * limits.radius}
						opacity='.12'
					/>
					<circle cx={cx} cy={cy} r={center} fill='var(--soft)' stroke='var(--accent)' strokeWidth={0.05} />
					<circle
						cx={cx}
						cy={cy}
						r={radius}
						pathLength={1}
						className='sortDraw'
						transform={`rotate(-90 ${cx} ${cy})`}
					/>
					{rim.map(({part, radius: r}) => (
						<line
							key={part.id}
							x1={cx}
							y1={cy}
							x2={part.x}
							y2={part.y}
							className='sortDraw'
							pathLength={1}
							opacity={part === p ? 1 : 0.62}
							style={{stroke: Math.abs((r / radius) - 1) > limits.radius ? 'var(--sortFail)' : undefined}}
						/>
					))}
					{step === 'Check'
						? (
							<polygon
								className='sortDraw'
								style={{stroke: 'var(--sub)'}}
								points={rim.map(a => xy(a.part)).join(' ')}
								pathLength={1}
							/>
						)
						: (
							<g className='sortReveal'>
								{tag(((cx + p.x) / 2) + 1.4, ((cy + p.y) / 2) + 1.6, 'r ' + format(point.radius))}
							</g>
						)}
				</>
			);
		}

		case 'Order': {
			return null;
		}
	}
}

const delay = (i: number, count: number): CSSProperties & {'--start': number} => ({'--start': (i / count) * 0.88});

type Props = {data: Measurements; step: Step; raw: boolean; onPick: (id: number) => void};
export function SortingDiagram({data, step, raw, onPick}: Props) {
	const {
		selected,
		parts,
		initial,
		ordered,
		shift,
		rows,
		ring: {cx, cy, regular},
		current,
		next,
	} = data;
	const isFinal = step === 'Order';
	const sequence = raw ? parts : ordered;
	const shade = (i: number) =>
		colors[Math.floor((i * colors.length) / Math.min(parts.length, colors.length)) % colors.length];
	const alpha = (p: Area) => {
		if (isFinal) {
			return 0.15;
		}

		if (step === 'Centroids') {
			return p === selected ? 1 : 0.82;
		}

		if (step === 'Angles') {
			return p === current.part || p === next.part ? 0.86 : 0.24;
		}

		return step === 'Radii' && p === selected ? 0.9 : 0.32;
	};

	return (
		<div className='sortBoard'>
			<svg viewBox='-4.4 -2.8 31 29.6' role='group' aria-label={step + ' diagram'}>
				<g className='sortAxes'>
					{ticks.map(n => (
						<g key={n}>
							<path d={`M0 ${n}H24M${n} 0V24`} />
							{(step !== 'Centroids' || Math.abs(selected.x - n) > 2.4)
								&& !(step === 'Angles' && n === 12) && (
								<text x={n} y={-1.2}>
									{n}
								</text>
							)}
							{(step !== 'Centroids' || Math.abs(selected.y - n) > 1.4) && (
								<text x={-1.25} y={n}>
									{n}
								</text>
							)}
						</g>
					))}
					<text x={25.4}>x →</text>
					<text y={25.5}>y ↓</text>
				</g>
				{isFinal
					&& !regular
					&& !raw
					&& rows.map(row => (
						<g key={row.y}>
							<rect
								x={-0.4}
								y={row.y - 0.3}
								width={24.8}
								height={row.height + 0.6}
								rx={0.3}
								fill='var(--accent)'
								opacity='.13'
							/>
							<path d={`M0 ${row.y + row.height}H24`} className='sortDash' />
						</g>
					))}
				{parts.map(p => (
					<path
						key={p.id}
						role='button'
						tabIndex={0}
						className='sortShape'
						aria-label={'Inspect area ' + (p.id + 1)}
						aria-pressed={selected === p}
						onClick={() => {
							onPick(p.id);
						}}
						onKeyDown={event => {
							if (!(event.key === 'Enter' || event.key === ' ')) {
								return;
							}

							event.preventDefault();
							onPick(p.id);
						}}
						d={p.d}
						transform={`translate(0 ${shift(p)})`}
						fill={shade(initial.findIndex(a => a.id === p.id))}
						opacity={alpha(p)}
					/>
				))}
				<g pointerEvents='none'>
					<Guides data={data} step={step} />
					{isFinal
						? sequence.map((p, i) => (
							<g className='sortAppear' style={delay(i, parts.length)} key={p.id}>
								<path d={p.d} fill={shade(i)} transform={`translate(0 ${shift(p)})`} />
								<circle
									cx={p.x}
									cy={p.y}
									r={0.91}
									className='sortNumber'
									stroke={selected === p ? 'var(--ink)' : shade(i)}
								/>
								<text x={p.x} y={p.y}>
									{i + 1}
								</text>
							</g>
						))
						: parts.map(p => (
							<circle
								key={p.id}
								cx={p.x}
								cy={p.y}
								r={p === selected ? 0.42 : 0.3}
								className={p === selected ? 'sortPoint chosen' : 'sortPoint'}
							/>
						))}
					{!isFinal && step !== 'Centroids' && <circle className='sortCenter' cx={cx} cy={cy} r={0.44} />}
				</g>
			</svg>
		</div>
	);
}
