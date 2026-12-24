import {useId, type CSSProperties} from 'react';
import type {Sequence} from './strategy-sequences.ts';
import type {Study} from './types.ts';

export const names: Record<string, string> = {
	union: 'Union',
	cutout: 'Cutout',
	'gap-layered': 'Layered Gap',
	'gap-centered': 'Centered Gap',
	mixed: 'Mixed',
};

export const overlays = {
	outline: 'Outline',
	seams: 'Shared edges',
	overlap: 'Overlap',
};
export type Overlay = keyof typeof overlays;
export type Draft = Study['drafts'][number];

export function swatch(key: string) {
	const [paint, opacity] = key.split('@', 2);
	const color = paint === 'currentColor' ? 'var(--ink)' : paint;
	return opacity ? `color-mix(in srgb, ${color} ${Number(opacity) * 100}%, transparent)` : color;
}

type DiagramProps = {
	analysis: Study['analysis'];
	selected: number | undefined;
	layers?: Overlay[] | undefined;
};

// Composite the original fills in paint order so antialiasing never
// exposes a hairline between adjacent pieces. Isolate only visible regions.
export function PaintDiagram({analysis, selected, layers}: DiagramProps) {
	const {diagram, size, paints} = analysis;
	const fills = selected === undefined
		? diagram.layers
		: diagram.regions.map((d, paint) => ({d, paint}));
	return (
		<div className='studyMap'>
			<svg viewBox={`0 0 ${size} ${size}`} role='img' aria-label={layers ? 'Color boundaries and overlap' : 'Visible paint regions'}>
				<g transform={`matrix(${diagram.matrix})`}>
					<g opacity={layers ? 0.16 : 1}>
						{fills.map(({d, paint}, i) => (
							<g key={i} className='studyPaint' opacity={selected === undefined || selected === paint ? 1 : 0.1}>
								<path d={d} fill={swatch(paints[paint])} style={{'--start': paint * 0.17} as CSSProperties} />
							</g>
						))}
					</g>
					{layers && (
						<g className='studyEdges'>
							{layers.includes('overlap') && <path d={diagram.overlap} fill='var(--overlap)' opacity={0.71} />}
							{layers.includes('outline') && (
								<path d={diagram.outline} fill='none' stroke='var(--outline)' strokeWidth={diagram.width} strokeLinejoin='round' />
							)}
							{layers.includes('seams') && <path d={diagram.seams} fill='var(--seams)' />}
						</g>
					)}
				</g>
			</svg>
		</div>
	);
}

function Shape({draft, size}: {draft: Draft; size: number}) {
	return (
		<svg viewBox='0 0 24 24' width={size} height={size} aria-hidden='true'>
			<path d={draft.path} fill='currentColor' />
		</svg>
	);
}

function Difference({source, draft}: {source: Draft; draft: Draft}) {
	const mask = useId();
	return (
		<svg viewBox='0 0 24 24' aria-hidden='true'>
			<defs>
				<mask id={mask}>
					<rect width='24' height='24' fill='white' />
					<path d={draft.path} fill='black' />
				</mask>
			</defs>
			<path d={draft.path} fill='currentColor' />
			<path d={source.path} fill='var(--sortFail)' mask={'url(#' + mask + ')'} />
		</svg>
	);
}

type CompareProps = {
	drafts: Draft[];
	selected: Draft;
	onPick: (name: string) => void;
	difference: boolean;
};

export function Comparison({drafts, selected, onPick, difference}: CompareProps) {
	const source = drafts.find(draft => draft.name === 'union')!;
	return (
		<div className='studyCompare'>
			{Object.entries(names).map(([key, label]) => {
				const draft = drafts.find(item => item.name === key);
				if (key === 'mixed' && !draft) {
					return null;
				}

				return (
					<button
						key={key}
						disabled={!draft}
						aria-pressed={selected.name === key}
						onClick={() => {
							onPick(key);
						}}
					>
						{draft
							? (
								<>
									{difference ? <Difference source={source} draft={draft} /> : <Shape draft={draft} size={84} />}
									<span><Shape draft={draft} size={16} /><Shape draft={draft} size={24} /></span>
								</>
							)
							: <small>Unavailable</small>}
						<b>{label}</b>
					</button>
				);
			})}
		</div>
	);
}

export function ScoreChart({drafts, selected, onPick}: Omit<CompareProps, 'difference'>) {
	return (
		<div className='studyChart'>
			{drafts.map((draft, i) => (
				<button
					key={draft.name}
					aria-pressed={draft.name === selected.name}
					onClick={() => {
						onPick(draft.name);
					}}
				>
					<Shape draft={draft} size={32} />
					<span>{names[draft.name]}</span>
					<strong>{draft.score}</strong>
					<span className='studyTrack'>
						<i style={{width: draft.score + '%', '--delay': i * 0.12} as CSSProperties} />
					</span>
				</button>
			))}
		</div>
	);
}

function GapReveal({gap}: Pick<Sequence, 'gap'>) {
	if (gap === 'wings') {
		return (
			<>
				<rect className='studyArc' width='24' height='6.6' />
				<rect className='studySeam' y='6.5' width='24' height='18' />
			</>
		);
	}

	if (gap === 'grips') {
		return (
			<>
				<rect className='studyGripLeft' width='12' height='24' />
				<rect className='studyGripRight' x='12' width='12' height='24' />
			</>
		);
	}

	return <rect className='studyGap' width='24' height='24' />;
}

function RevealMasks({features, gap, sequence}: {features: string; gap: string; sequence: Sequence}) {
	return (
		<defs>
			<mask id={features} fill='black'>
				<rect width='24' height='24' fill='white' />
				{sequence.openings.map(([start, x, y, rx, ry], i) => (
					<ellipse key={i} cx={x} cy={y} rx={rx} ry={ry} style={{'--start': start} as CSSProperties} />
				))}
			</mask>
			<mask id={gap} fill='black'>
				<rect width='24' height='24' fill='white' />
				<GapReveal gap={sequence.gap} />
			</mask>
		</defs>
	);
}

export function Winner({drafts, sequence}: {drafts: Draft[]; sequence: Sequence | undefined}) {
	const [draft] = drafts;
	const union = drafts.find(item => item.name === 'union');
	const cutout = drafts.find(item => item.name === 'cutout');
	const features = useId();
	const gap = useId();
	const hasStages = draft.name === 'mixed' && union !== undefined && cutout !== undefined;
	const reveal = hasStages ? sequence : undefined;
	return (
		<div className={reveal ? 'studyWinner studySequence' : 'studyWinner'}>
			{hasStages
				? (
					<svg viewBox='0 0 24 24' aria-hidden='true' fill='currentColor'>
						{reveal && <RevealMasks sequence={reveal} features={features} gap={gap} />}
						<path d={draft.path} />
						<path className='studyCutout' d={cutout.path} mask={reveal ? 'url(#' + gap + ')' : undefined} />
						<path className='studyUnion' d={union.path} mask={reveal ? 'url(#' + features + ')' : undefined} />
					</svg>
				)
				: <Shape draft={draft} size={190} />}
			{reveal && (
				<>
					<strong aria-hidden='true' className='studySilhouette'>Union</strong>
					<strong aria-hidden='true' className='studyOpenings'>Cutout</strong>
					<strong aria-hidden='true' className='studySpacing'>Layered Gap</strong>
				</>
			)}
			<strong className='studyResult'>{names[draft.name]}</strong>
			<span>{draft.score} / 100</span>
		</div>
	);
}
