import {useEffect, useRef, useState} from 'react';
import {
	ChevronLeft,
	ChevronRight,
	Pause,
	Play,
} from 'lucide-react';
import './sorting-guide.css';

const speeds = [1, 1.5, 2, 0.75];
const reducedMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');

export function usePlayback(shouldAutoPlay: boolean, last: number, isReady = true) {
	const [index, setIndex] = useState(0);
	const [speed, setSpeed] = useState(1);
	const [mode, setMode] = useState<'play' | 'step' | 'pause' | 'done'>(
		shouldAutoPlay && !reducedMotion.matches ? 'play' : 'step',
	);
	const root = useRef<HTMLDivElement>(null);
	const progress = useRef(0);
	const [run, restart] = useState(0);
	const isPlaying = mode === 'play';

	function go(to: number, shouldPlay = false) {
		progress.current = 0;
		setIndex(to);
		setMode(shouldPlay ? 'play' : 'step');
		restart(n => n + 1);
	}

	function finish() {
		progress.current = 1;
		setMode('done');
	}

	function toggle() {
		if (isPlaying) {
			setMode('pause');
		} else if (mode === 'pause') {
			setMode('play');
		} else {
			go(index === last ? 0 : index, true);
		}
	}

	useEffect(() => {
		if (!isReady || mode === 'pause') {
			return;
		}

		const element = root.current!;
		const isReduce = reducedMotion.matches;
		const duration = isPlaying ? 7400 : (index === last ? 3400 : 2000);
		const animation = index === last ? 3400 : 2000;
		let previous = performance.now();
		let frame = 0;
		function tick(now: number) {
			const elapsed = Math.max(0, now - previous);
			previous = now;
			const t =
				mode === 'done' || (isReduce && !isPlaying)
					? 1
					: Math.min(1, progress.current + ((elapsed * speed) / duration));
			progress.current = t;
			element.style.setProperty('--sortTime', String(isReduce ? 1 : Math.min(1, (t * duration) / animation)));
			element.style.setProperty('--sortProgress', String(t));
			if (t < 1) {
				frame = requestAnimationFrame(tick);
			} else if (isPlaying && index < last) {
				go(index + 1, true);
			} else {
				setMode('done');
			}
		}

		tick(previous);
		return () => {
			cancelAnimationFrame(frame);
		};
	}, [run, index, speed, mode, isPlaying, last, isReady]);
	return {
		root,
		index,
		playing: isPlaying,
		go,
		finish,
		toggle,
		speed,
		cycle() {
			setSpeed(speeds[(speeds.indexOf(speed) + 1) % speeds.length]);
		},
	};
}

type Controls = {
	playback: ReturnType<typeof usePlayback>;
	steps: readonly string[];
	visit: (index: number) => void;
	onPlay: () => void;
};

export function LessonControls({playback, steps, visit, onPlay}: Controls) {
	const {index, playing, toggle, speed, cycle} = playback;
	const last = steps.length - 1;
	return (
		<div className='sortControls'>
			<div className='sortPlayback'>
				<button
					className='plain square'
					disabled={!index}
					aria-label='Previous step'
					onClick={() => {
						visit(index - 1);
					}}
				>
					<ChevronLeft />
				</button>
				<button
					className='btn primary'
					onClick={() => {
						onPlay();
						toggle();
					}}
				>
					{playing ? <Pause size={14} /> : <Play size={14} />}
					{playing ? 'Pause' : (index === last ? 'Replay' : 'Play')}
				</button>
				<button
					className='plain square'
					disabled={index === last}
					aria-label='Next step'
					onClick={() => {
						visit(index + 1);
					}}
				>
					<ChevronRight />
				</button>
			</div>
			<div className='sortSteps' role='group' aria-label='Steps'>
				{steps.map((name, i) => (
					<button
						key={name}
						aria-current={i === index ? 'step' : undefined}
						onClick={() => {
							visit(i);
						}}
					>
						<span>
							<i
								style={{
									transform:
										'scaleX(' + (i === index ? 'var(--sortProgress)' : Number(i < index)) + ')',
								}}
							/>
						</span>
						{name}
					</button>
				))}
			</div>
			<button className='btn' aria-label='Playback speed' onClick={cycle}>
				{speed}×
			</button>
		</div>
	);
}
