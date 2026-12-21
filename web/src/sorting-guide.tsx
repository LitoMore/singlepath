import {
	useEffect,
	useState,
	type CSSProperties,
} from 'react';
import {
	Calculator,
	RotateCcw,
} from 'lucide-react';
import type {useConversion} from './use-conversion.ts';
import {
	layouts,
	titles,
	measureExample,
	steps,
	percent,
	format,
	type Layout,
	type Example,
} from './sorting-example.ts';
import {SortingNotes, MathNotes} from './sorting-notes.tsx';
import {SortingDiagram} from './sorting-diagram.tsx';
import {LessonControls, usePlayback} from './lesson-playback.tsx';

type Props = {
	requestAreas: ReturnType<typeof useConversion>['requestAreas'];
	shouldAutoPlay: boolean;
};

const last = steps.length - 1;

function Lesson({examples, shouldAutoPlay}: {examples: Record<Layout, Example>; shouldAutoPlay: boolean}) {
	const [layout, setLayout] = useState<Layout>('bloom');
	const [offset, setOffset] = useState(2);
	const [selection, select] = useState<number>();
	const [raw, compare] = useState(false);
	const [math, showMath] = useState(false);
	const playback = usePlayback(shouldAutoPlay, last);
	const {root, index, go, finish} = playback;
	const step = steps[index];
	const isMove = layout === 'offset';
	const data = measureExample(examples[layout], isMove ? offset : undefined, selection);

	function visit(i: number) {
		showMath(false);
		compare(false);
		go(i);
	}

	function shift(value: number) {
		finish();
		setOffset(value);
	}

	return (
		<div
			className='sortLesson'
			ref={root}
			onKeyDown={event => {
				if (event.target instanceof HTMLInputElement || event.altKey || event.ctrlKey || event.metaKey || !(event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
					return;
				}

				event.preventDefault();
				visit(Math.max(0, Math.min(last, index + (event.key === 'ArrowRight' ? 1 : -1))));
			}}
		>
			<div className='sortTools'>
				<div className='modes' role='group' aria-label='Example'>
					{(Object.keys(layouts) as Layout[]).map(name => (
						<button
							key={name}
							aria-pressed={layout === name}
							onClick={() => {
								setLayout(name);
								select(undefined);
								visit(index);
							}}
						>
							{titles[name]}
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
					<Calculator size={15} />
					<span>{math ? 'Back to steps' : 'Show math'}</span>
				</button>
			</div>
			<div className='sortContent'>
				<SortingDiagram
					data={data}
					step={step}
					raw={raw}
					onPick={id => {
						finish();
						select(id);
					}}
				/>
				<div className='sortSide'>
					<div className='sortNotes' key={math ? 'math' : step + layout}>
						{math
							? (
								<MathNotes data={data} />
							)
							: (
								<>
									<div className='sortCaption'>
										<span>
											Step {index + 1} of {steps.length}
										</span>
										<button
											className='plain'
											onClick={() => {
												go(index);
											}}
										>
											<RotateCcw size={14} />
											Replay step
										</button>
									</div>
									<SortingNotes
										data={data}
										step={step}
										raw={raw}
										compare={value => {
											compare(value);
											go(index);
										}}
									/>
								</>
							)}
					</div>
					{isMove && !math && (
						<div className='sortExperiment'>
							<label>
								Move inward
								<input
									type='range'
									aria-label='Move inward'
									min={0}
									max={4.8}
									step={0.05}
									value={offset}
									style={{'--progress': ((offset / 4.8) * 100) + '%'} as CSSProperties}
									onChange={event => {
										shift(event.target.valueAsNumber);
									}}
								/>
								<output>{format(offset)}</output>
							</label>
							<div>
								<span>
									{percent(data.ring.radiusError)} · {data.decision}
								</span>
								{[1.25, 1.3].map(v => (
									<button
										key={v}
										className='plain'
										aria-pressed={v === offset}
										onClick={() => {
											shift(v);
										}}
									>
										{format(v)}
									</button>
								))}
							</div>
						</div>
					)}
				</div>
				<LessonControls
					playback={playback}
					steps={steps}
					visit={visit}
					onPlay={() => {
						showMath(false);
						compare(false);
					}}
				/>
			</div>
		</div>
	);
}

export default function SortingGuide({requestAreas, shouldAutoPlay}: Props) {
	const [examples, setExamples] = useState<Record<Layout, Example>>();
	const [error, fail] = useState('');
	useEffect(() => {
		if (!requestAreas) {
			return;
		}

		const items = Object.keys(layouts) as Layout[];
		const loaded: Partial<Record<Layout, Example>> = {};
		const cancel = items.map(name =>
			requestAreas({path: layouts[name], size: 24, sample: true}, result => {
				if ('error' in result || !result.samples) {
					fail('Unable to load sorting examples. Close the guide and try again.');
					return;
				}

				loaded[name] = {parts: result.parts, samples: result.samples};
				if (items.every(key => loaded[key])) {
					setExamples(loaded as Record<Layout, Example>);
				}
			}),
		);
		return () => {
			for (const stop of cancel) {
				stop();
			}
		};
	}, [requestAreas]);
	if (error) {
		return <p role='alert'>{error}</p>;
	}

	return examples ? <Lesson examples={examples} shouldAutoPlay={shouldAutoPlay} /> : <p role='status'>Loading examples…</p>;
}
