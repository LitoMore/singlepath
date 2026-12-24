import {useEffect, useState, type CSSProperties} from 'react';
import {Calculator, Check, RotateCcw} from 'lucide-react';
import type {Study} from './types.ts';
import type {useConversion} from './use-conversion.ts';
import {Icon} from './preview-tools.tsx';
import {sequences, type Sequence} from './strategy-sequences.ts';
import {defaultExample, examples} from './examples.ts';
import {LessonControls, usePlayback} from './lesson-playback.tsx';
import {
	Comparison,
	names,
	overlays,
	PaintDiagram,
	ScoreChart,
	swatch,
	Winner,
	type Draft,
	type Overlay,
} from './strategy-diagram.tsx';
import './strategy-guide.css';

const steps = ['Analyze', 'Boundaries', 'Compare', 'Score', 'Decision'];
const last = steps.length - 1;
const layouts = [defaultExample.title, ...sequences.map(item => item.label), 'Layers', 'Duotone', 'Orbit', 'Shield', 'Move a shape'];
const exampleXml = (label: string) => examples[label.toLowerCase() + '.svg'];
const layerKeys = Object.keys(overlays) as Overlay[];
const percent = (value: number) => (value * 100).toFixed(1) + '%';
const description: Record<string, string> = {
	mixed: 'Open enclosed details and separate neighboring shapes, even within a single region.',
	union: 'Merge all visible paint. The silhouette stays solid wherever two colors meet.',
	cutout: 'Remove the suggested paint. An enclosed mark becomes transparent, but a paint on the outside can leave a notch.',
	'gap-layered': 'Keep the upper edge intact and cut the full gap from the shape below it.',
	'gap-centered': 'Take half the gap from each side so the opening stays centered on the original edge.',
};

function movingSource(x: number) {
	return `<svg viewBox="0 0 24 24"><rect x="2" y="5" width="14" height="14" rx="3" fill="#4563ee"/><circle cx="${x}" cy="12" r="3.25" fill="#fb8052"/></svg>`;
}

function Experiment({x, move, winner}: {x: number; move: (x: number) => void; winner: string}) {
	return (
		<div className='sortExperiment'>
			<label>
				Circle position
				<input
					type='range'
					min={9}
					max={20.5}
					step={0.25}
					value={x}
					style={{'--progress': ((x - 9) * 100 / 11.5) + '%'} as CSSProperties}
					onChange={event => {
						move(event.target.valueAsNumber);
					}}
				/>
				<output>{x.toFixed(2)}</output>
			</label>
			<div>
				<span aria-live='polite'>{winner}</span>
				{Object.entries({Apart: 20.5, Overlap: 16, Inside: 9}).map(([label, value]) => (
					<button
						key={label}
						className='plain'
						aria-pressed={x === value}
						onClick={() => {
							move(value);
						}}
					>
						{label}
					</button>
				))}
			</div>
		</div>
	);
}

function Drawing({x, move, paint}: {x: number; move: (x: number) => void; paint: number | undefined}) {
	return (
		<div className='studyMove'>
			<svg
				viewBox='0 0 26 24'
				aria-label='Drag the orange circle horizontally'
				onPointerDown={event => {
					event.currentTarget.setPointerCapture(event.pointerId);
				}}
				onPointerMove={event => {
					const svg = event.currentTarget;
					if (!svg.hasPointerCapture(event.pointerId)) {
						return;
					}

					const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()!.inverse());
					move(Math.max(9, Math.min(20.5, Math.round((point.x - 1) * 4) / 4)));
				}}
			>
				<rect x='3' y='5' width='14' height='14' rx='3' fill='#4563ee' opacity={paint === 0 ? 0.15 : 1} />
				<path d='M10 12H21.5' fill='none' stroke='var(--dim)' strokeDasharray='.24 .24' strokeWidth='.11' />
				<circle cx={x + 1} cy='12' r='3.25' fill='#fb8052' opacity={paint === 1 ? 0.15 : 1} />
				<path d='M-.6-.6l-.6.6.6.6M.6-.6l.6.6-.6.6' transform={'translate(' + (x + 1) + ' 12)'} stroke='white' strokeWidth='.2' fill='none' />
			</svg>
			<span>Drag the circle or use the slider</span>
		</div>
	);
}

function explanation(study: Study, xml: string, sequence: Sequence | undefined) {
	const {drafts, analysis, recommendation} = study;
	const best = drafts[0];
	if (best.name === 'mixed') {
		if (sequence) {
			return sequence.decision;
		}

		return xml === defaultExample.xml
			? 'Cutout turns the cyan window into a round opening. Layered Gap follows the curve of the yellow flame and trims the orange flame underneath.'
			: recommendation.reason;
	}

	if (best.name === 'union') {
		return recommendation.reason + ' Adding space or removing a color would change the artwork unnecessarily.';
	}

	if (best.name === 'cutout') {
		return 'The contrasting paint sits inside the outline. Removing it reveals the detail as open space without cutting through the outside edge.';
	}

	const overlap = percent(analysis.overlap);
	const placement = best.name === 'gap-layered'
		? 'The shapes overlap across ' + overlap + ' of the painted area. Layered keeps the upper edge intact.'
		: 'Only ' + overlap + ' of the painted area overlaps. Centered splits the gap evenly.';
	return 'Union hides the shared edge. ' + placement;
}

function Breakdown({draft}: {draft: Draft}) {
	return (
		<>
			{Object.entries(draft.points).map(([key, value]) => (
				<div className='sortStat' key={key}><span>{key}</span><strong>{Number(value.toFixed(2))}</strong></div>
			))}
			<div className='sortStat'><span>Rounded total</span><strong>{draft.score} / 100</strong></div>
		</>
	);
}

function MathNotes({study, draft}: {study: Study; draft: Draft}) {
	const {analysis, recommendation} = study;
	return (
		<>
			<h3>How the scores add up</h3>
			<p>Auto samples a 512 × 512 paint map and checks neighboring pixels. Similar shades can share a solid silhouette.</p>
			<div className='sortFormula'>
				<strong>{names[draft.name]}</strong>
				<span>{Object.values(draft.points).map(n => Number(n.toFixed(2))).join(' + ')} ≈ {draft.score}</span>
			</div>
			<h3>Union</h3>
			<p>With no distinct shared edge, Union scores 100 and the other options score 0. Otherwise Union scores 30.</p>
			<h3>Cutout</h3>
			<p>
				Up to 35 points for shared edges with just one side removed, plus 40 for a complete outline.
				If any outline is lost, multiply the surviving fraction by 15 instead. Add up to 25 for contrast.
			</p>
			<h3>Gap</h3>
			<p>
				Start at 65. Overlap covers {percent(analysis.overlap)} of the painted area.
				Above 1%, Layered gets 10 extra points. Otherwise Centered gets them. Contrast adds up to 20.
			</p>
			<h3>Mixed</h3>
			<p>When one or more regions need a combination of treatments, start at 75 and add up to 25 for contrast across the whole icon.</p>
			<h3>Small-size contrast</h3>
			<p>
				At each shared edge, measure the highest and lowest opacity in a 3 × 3 pixel window.
				Average their difference across edges and across the 16 px and 24 px previews. Round only the final score.
			</p>
			<h3>Confidence</h3>
			<p>
				The lead over the next different strategy is {analysis.margin} points. A score below 75 or a lead under 5 gives low confidence.
				Otherwise a lead of at least 15 gives high confidence, and a smaller lead gives medium confidence.
				Here confidence is {recommendation.confidence}.
			</p>
		</>
	);
}

type CompareProps = {
	draft: Draft;
	difference: boolean;
	hasAll: boolean;
	toggle: () => void;
};

function CompareNotes({draft, difference, hasAll, toggle}: CompareProps) {
	const note = hasAll ? 'Both Gap previews use a width of 0.5 units.' : 'Unavailable previews could not create a gap at this distance.';
	return (
		<>
			<h3>{names[draft.name]}</h3>
			<p>{description[draft.name]}</p>
			<p>Select a preview to compare its 16 px and 24 px versions.</p>
			<label className='studyCheck'>
				<input type='checkbox' checked={difference} onChange={toggle} /> Show differences
			</label>
			<small>{difference ? 'Red marks coverage missing from the fitted Union silhouette.' : note}</small>
		</>
	);
}

type PaintProps = {
	analysis: Study['analysis'];
	paint: number | undefined;
	isMove: boolean;
	selectPaint: (value: number | undefined) => void;
};

function PaintNotes({analysis, paint, isMove, selectPaint}: PaintProps) {
	const {paints, outline, perimeter, overlap} = analysis;
	return (
		<>
			<h3>Which colors form the outline?</h3>
			<p>
				{isMove ? 'Move the circle from outside the square to inside it.' : 'Select a paint to isolate its visible regions.'}
				{' '}Each percentage shows its share of the edges touching transparency.
			</p>
			{paints.map((key, i) => (
				<button
					className='sortStat studySwatch'
					key={key}
					aria-pressed={paint === i}
					onClick={() => {
						selectPaint(paint === i ? undefined : i);
					}}
				>
					<i style={{background: swatch(key)}} />{key}
					<strong>{percent(outline[i + 1] / perimeter)}</strong>
				</button>
			))}
			<small>{paints.length} visible paints · {percent(overlap)} overlap</small>
		</>
	);
}

type EdgeProps = {
	analysis: Study['analysis'];
	sequence: Sequence | undefined;
	layers: Overlay[];
	setLayers: (value: Overlay[]) => void;
};

function EdgeNotes({analysis, sequence, layers, setLayers}: EdgeProps) {
	const {seams, perimeter, overlap} = analysis;
	const hasSeams = seams > 0;
	const hint = sequence?.boundaries ?? 'A solid fill would hide the shared edges. Toggle each layer to see what could disappear.';
	return (
		<>
			<h3>{hasSeams ? 'Where do colors meet?' : 'No shared edge'}</h3>
			<p>{hasSeams ? hint : 'The shapes are already separated. Union keeps the space between them.'}</p>
			{layerKeys.map(key => (
				<button
					className='sortStat studySwatch'
					key={key}
					aria-pressed={layers.includes(key)}
					onClick={() => {
						setLayers(layers.includes(key) ? layers.filter(item => item !== key) : [...layers, key]);
					}}
				>
					<i style={{background: 'var(--' + key + ')'}} />{overlays[key]}
					<strong>{key === 'overlap' ? percent(overlap) : (key === 'seams' ? seams : perimeter) + ' edges'}</strong>
					<Check size={14} />
				</button>
			))}
			<small>Edge counts measure neighboring pixel pairs on the 512 × 512 map.</small>
		</>
	);
}

type Props = {
	requestStudy: ReturnType<typeof useConversion>['requestStudy'];
	shouldAutoPlay: boolean;
};

function useStudy(requestStudy: Props['requestStudy'], xml: string, isMove: boolean) {
	const [loaded, setLoaded] = useState<{xml: string; study: Study}>();
	const [error, fail] = useState('');
	useEffect(() => {
		if (!requestStudy) {
			return;
		}

		fail('');
		let cancel: (() => void) | undefined;
		const timer = setTimeout(() => {
			cancel = requestStudy({study: xml}, data => {
				if ('error' in data) {
					fail(data.error);
				} else {
					setLoaded({xml, study: data});
				}
			});
		}, isMove ? 65 : 0);
		return () => {
			clearTimeout(timer);
			cancel?.();
		};
	}, [requestStudy, xml, isMove]);

	return {loaded, error};
}

export default function StrategyGuide({requestStudy, shouldAutoPlay}: Props) {
	const [layout, setLayout] = useState(layouts[0]);
	const [x, setX] = useState(16);
	const [math, showMath] = useState(false);
	const [layers, setLayers] = useState(layerKeys);
	const [paint, selectPaint] = useState<number>();
	const [choice, select] = useState('');
	const [difference, showDifference] = useState(false);
	const isMove = layout === 'Move a shape';
	const xml = isMove ? movingSource(x) : exampleXml(layout);
	const {loaded, error} = useStudy(requestStudy, xml, isMove);
	const playback = usePlayback(shouldAutoPlay, last, loaded?.xml === xml);
	const {root, index, go, finish} = playback;
	const step = steps[index];

	function visit(i: number) {
		showMath(false);
		go(i);
	}

	function move(value: number) {
		finish();
		setX(value);
	}

	function onPick(name: string) {
		finish();
		select(name);
	}

	if (!loaded) {
		return error ? <p role='alert'>{error}</p> : <p role='status'>Analyzing the example…</p>;
	}

	const {study} = loaded;
	const {analysis, drafts, recommendation} = study;
	const {margin} = analysis;
	const best = drafts[0];
	const next = drafts.find(item => item.strategy !== best.strategy);
	const selected = drafts.find(item => item.name === choice) ?? best;
	const isPending = xml !== loaded.xml;
	const sequence = sequences.find(item => exampleXml(item.label) === loaded.xml);

	function diagram() {
		switch (step) {
			case 'Analyze': {
				return isMove
					? <Drawing x={x} move={move} paint={paint} />
					: <PaintDiagram analysis={analysis} selected={paint} />;
			}

			case 'Boundaries': {
				return <PaintDiagram analysis={analysis} selected={undefined} layers={layers} />;
			}

			case 'Compare': {
				return <Comparison drafts={drafts} selected={selected} onPick={onPick} difference={difference} />;
			}

			case 'Score': {
				return <ScoreChart drafts={drafts} selected={selected} onPick={onPick} />;
			}

			default: {
				return <Winner drafts={drafts} sequence={sequence} />;
			}
		}
	}

	return (
		<div
			className='sortLesson studyLesson'
			ref={root}
			onKeyDown={event => {
				if (event.target instanceof HTMLInputElement || event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) {
					return;
				}

				event.preventDefault();
				visit(Math.max(0, Math.min(last, index + (event.key === 'ArrowRight' ? 1 : -1))));
			}}
		>
			<div className='sortTools'>
				<div className='modes studyExamples' role='group' aria-label='Example'>
					{layouts.map(label => (
						<button
							key={label}
							title={label}
							aria-label={label}
							aria-pressed={layout === label}
							onClick={() => {
								setLayout(label);
								selectPaint(undefined);
								select('');
								setLayers(layerKeys);
								visit(label === 'Move a shape' ? 0 : index);
							}}
						>
							{label !== 'Move a shape' && <Icon svg={exampleXml(label)} width={24} />}
							<span>{label}</span>
						</button>
					))}
				</div>
				<button
					className='plain'
					aria-pressed={math}
					aria-label={math ? 'Back to steps' : 'Show math'}
					onClick={() => {
						finish();
						showMath(!math);
					}}
				>
					<Calculator size={15} /><span>{math ? 'Back to steps' : 'Show math'}</span>
				</button>
			</div>
			<div className='sortContent' aria-busy={isPending}>
				<div className='sortBoard studyBoard' key={step + layout}>
					{diagram()}
				</div>
				<div className='sortSide'>
					<div className='sortNotes' key={math ? 'math' : step + layout}>
						{error && <p role='alert'>{error}</p>}
						{math
							? <MathNotes study={study} draft={step === 'Decision' ? best : selected} />
							: (
								<>
									<div className='sortCaption'>
										Step {index + 1} of {steps.length}
										<button className='plain' onClick={() => {
											go(index);
										}}>
											<RotateCcw size={14} /> Replay step
										</button>
									</div>
									{step === 'Analyze' && (
										<PaintNotes
											analysis={analysis}
											isMove={isMove}
											paint={paint}
											selectPaint={value => {
												finish();
												selectPaint(value);
											}}
										/>
									)}
									{step === 'Boundaries' && (
										<EdgeNotes
											analysis={analysis}
											sequence={sequence}
											layers={layers}
											setLayers={value => {
												finish();
												setLayers(value);
											}}
										/>
									)}
									{step === 'Compare' && (
										<CompareNotes
											draft={selected}
											difference={difference}
											hasAll={drafts.filter(item => item.strategy === 'gap').length === 2}
											toggle={() => {
												finish();
												showDifference(!difference);
											}}
										/>
									)}
									{step === 'Score' && (
										<>
											<h3>{names[selected.name]}</h3>
											<p>Select a bar to see how the points add up.</p>
											<Breakdown draft={selected} />
										</>
									)}
									{step === 'Decision' && (
										<>
											<h3>Why {names[best.name]}?</h3>
											<p>{explanation(study, loaded.xml, sequence)}</p>
											<div className='sortFormula'>
												<strong className='studyConfidence'>{recommendation.confidence} confidence</strong>
												{next && <span>{margin} points ahead of {names[next.name]}</span>}
											</div>
											<small>Confidence compares different strategies. Both Gap placements count as one strategy.</small>
										</>
									)}
								</>
							)}
					</div>
					{isMove && <Experiment x={x} move={move} winner={isPending ? 'Updating…' : names[best.name]} />}
				</div>
				<LessonControls
					steps={steps}
					playback={playback}
					visit={visit}
					onPlay={() => {
						showMath(false);
					}}
				/>
			</div>
		</div>
	);
}
