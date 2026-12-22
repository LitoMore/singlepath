import {useId, type CSSProperties} from 'react';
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

export function Winner({draft}: {draft: Draft}) {
	return (
		<div className='studyWinner'>
			<Shape draft={draft} size={190} />
			<strong>{names[draft.name]}</strong>
			<span>{draft.score} / 100</span>
		</div>
	);
}
