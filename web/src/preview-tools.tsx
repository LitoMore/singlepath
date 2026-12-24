import type {Ref} from 'react';
import {
	ArrowRight,
	Check,
	LoaderCircle,
	CircleHelp,
	Grid2X2,
	Maximize2,
	Scan,
} from 'lucide-react';
import type {GapMode, Result, Strategy} from './types.ts';

export const labels = {
	original: 'Original',
	custom: 'Custom',
	union: 'Union',
	cutout: 'Cutout',
	gap: 'Gap',
	mixed: 'Mixed',
};
const hints = {
	original: 'Source artwork',
	custom: 'Edited regions',
	union: 'Merge all shapes',
	cutout: 'Remove selected paints',
	gap: 'Separate colors',
	mixed: 'Combine treatments',
};
export const placements = {
	layered: {
		name: 'Layered',
		hint: 'Keep the upper edge and trim the layer below.',
	},
	centered: {
		name: 'Centered',
		hint: 'Trim both sides of each boundary equally.',
	},
} as const;

export type Background = 'dots' | 'white' | 'dark' | 'grid';

type Props = {
	edit: (() => void) | undefined;
	result: Result | undefined;
	loading: boolean;
	guideRef: Ref<HTMLButtonElement> | undefined;
	showGuide: () => void;
	bg: Background;
	setBg: (value: Background) => void;
	isAutomatic: boolean;
	selection: string;
	toggleAuto: () => void;
	zoom: () => void;
};

export function PreviewTools({bg, setBg, isAutomatic, result, selection, toggleAuto, zoom, guideRef, showGuide, edit, loading}: Props) {
	const auto = result?.auto;
	const count = result?.regions?.length;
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
						: 'Compare available treatments and select a strategy'}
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
				{edit && result && result.colors.length > 1 && (
					<button className='plain editRegions' disabled={loading} onClick={edit} aria-label='Edit regions'>
						<Scan size={15} />Edit regions{count !== undefined && <span>{count}</span>}
					</button>
				)}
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

export const svgUrl = (svg: string) =>
	'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
export function Icon({
	svg,
	width,
	alt = '',
}: {
	svg: string;
	width?: number;
	alt?: string;
}) {
	return (
		<img
			draggable={false}
			width={width}
			height={width}
			className='art'
			alt={alt}
			src={svgUrl(svg)}
		/>
	);
}

type PanelsProps = {
	result: Result | undefined;
	strategy: Strategy | 'custom';
	bg: Background;
	dark: boolean;
	isLarge?: boolean;
	gap: number;
	gapMode: GapMode;
	loading: boolean;
	choose: (value: Strategy | 'custom') => void;
};

type BodyProps = Pick<PanelsProps, 'result' | 'loading'> & {
	name: keyof typeof labels;
	selected: boolean;
	svg: string | undefined;
	issue: string | undefined;
	caption: string;
};

function PanelBody({name, selected, svg, issue, result, loading, caption}: BodyProps) {
	const isOriginal = name === 'original';
	return (
		<>
			<div className='panelTitle'>
				<span>{labels[name]}</span>
				{isOriginal
					? (
						<span className='paintDots'>
							{result?.colors.slice(0, 5).map(c => (
								<i
									key={c}
									style={{background: result.swatches[c]?.swatch ?? c}}
								/>
							))}
						</span>
					)
					: (
						<span className='radio'>
							{selected && <Check size={12} strokeWidth={3.6} />}
						</span>
					)}
			</div>
			<div className='stage'>
				{svg
					? (
						<Icon svg={svg} alt={labels[name]} />
					)
					: (loading
						? (
							<LoaderCircle className='spin' />
						)
						: (
							<span className='muted'>
								{issue ?? (name === 'mixed' ? 'No distinct regional treatments' : (isOriginal ? 'No preview' : 'Requires two paints'))}
							</span>
						))}
			</div>
			<span className='caption'>{caption}</span>
		</>
	);
}

export function Panels({result, strategy, bg, dark, isLarge, gap, gapMode, loading, choose}: PanelsProps) {
	// An SVG loaded as an image cannot inherit the page's currentColor.
	// Set it on the preview root so explicit fills and gradients stay intact.
	const original = bg === 'dark' || (dark && bg === 'dots')
		? result?.original?.replace('<svg ', '<svg color="white" ')
		: result?.original;
	const mixedLabels = new Set(result?.regions?.flatMap(region => {
		if (!('gapMode' in region)) {
			return [labels[region.strategy]];
		}

		const placement = placements[region.gapMode].name + ' Gap';
		return region.strategy === 'mixed' ? [labels.cutout, placement] : [placement];
	}));
	return (
		<div className={'panels ' + bg + (isLarge === true ? ' large' : '')}>
			{(['original', 'custom', 'union', 'cutout', 'gap', 'mixed'] as const).map(key => {
				if ((key === 'custom' || key === 'mixed') && key !== strategy && result?.variants[key] === undefined) {
					return null;
				}

				const isOriginal = key === 'original';
				const svg = isOriginal ? original : result?.variants[key]?.svg;
				const isSelected = key === strategy;
				const issue = isOriginal
					? Object.values(result?.issues ?? {})[0]
					: result?.issues[key];
				let caption: string = hints[key];
				if (key === 'gap' && svg) {
					caption = placements[gapMode].name + ' · ' + gap.toFixed(1) + ' px';
				} else if (key === 'mixed' && svg) {
					caption = [...mixedLabels].join(' + ');
				}

				const body = <PanelBody name={key} selected={isSelected} svg={svg} issue={issue} result={result} loading={loading} caption={caption} />;
				return isOriginal
					? (
						<div className='panel original' key={key}>
							{body}
						</div>
					)
					: (
						<button
							type='button'
							disabled={!svg && !issue}
							key={key}
							className={'panel ' + (isSelected ? 'selected' : '')}
							aria-pressed={isSelected}
							onClick={() => {
								choose(key);
							}}
						>
							{body}
						</button>
					);
			})}
		</div>
	);
}
