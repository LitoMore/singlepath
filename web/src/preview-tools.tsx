import type {Ref} from 'react';
import {
	ArrowRight,
	CircleHelp,
	Grid2X2,
	Maximize2,
} from 'lucide-react';
import type {Result} from './types.ts';

export type Background = 'dots' | 'white' | 'dark' | 'grid';

type Props = {
	guideRef: Ref<HTMLButtonElement> | undefined;
	showGuide: () => void;
	bg: Background;
	setBg: (value: Background) => void;
	isAutomatic: boolean;
	auto: Result['auto'];
	selection: string;
	toggleAuto: () => void;
	zoom: () => void;
};

export function PreviewTools({bg, setBg, isAutomatic, auto, selection, toggleAuto, zoom, guideRef, showGuide}: Props) {
	return (
		<>
			<div className='group strategyTools'>
				<button
					type='button'
					className='autoStrategy'
					role='switch'
					aria-checked={isAutomatic}
					title={isAutomatic && auto
						? auto.reason + ' (' + auto.confidence + ' confidence)'
						: 'Compare Union, Cutout and Gap and select a strategy'}
					onClick={toggleAuto}
				>
					<i aria-hidden='true' />
					Auto-select strategy
				</button>
				<span className='strategyResult' role='status'>
					{isAutomatic && auto && (
						<>
							<ArrowRight size={14} aria-hidden='true' />
							{selection}{auto.confidence === 'low' && ' · Review'}
						</>
					)}
				</span>
				<button
					ref={guideRef}
					className='plain strategyHelp'
					data-lesson='strategy'
					aria-label='How strategy selection works'
					title='How strategy selection works'
					aria-haspopup='dialog'
					onClick={showGuide}
				>
					<CircleHelp size={15} />
					<span>How strategy selection works</span>
				</button>
			</div>
			<div className='group viewTools'>
				{(['dots', 'white', 'grid', 'dark'] as const).map(v => (
					<button
						key={v}
						title={v === 'grid' ? 'Transparency grid' : v + ' background'}
						aria-label={v + ' background'}
						aria-pressed={bg === v}
						onClick={() => {
							setBg(v);
						}}
						className={'swatch ' + v}
					>
						{v === 'dots' && <Grid2X2 size={14} />}
					</button>
				))}
				<i className='sep' />
				<button
					className='plain square'
					title='Enlarge previews'
					aria-label='Enlarge previews'
					onClick={zoom}
				>
					<Maximize2 />
				</button>
			</div>
		</>
	);
}
