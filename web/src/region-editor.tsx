import {
	useEffect,
	useMemo,
	useRef,
	useState,
	type CSSProperties,
} from 'react';
import {
	Check,
	LoaderCircle,
	RotateCcw,
	Scan,
} from 'lucide-react';
import {
	labels,
	placements,
	svgUrl,
	type Background,
} from './preview-tools.tsx';
import type {useConversion} from './use-conversion.ts';
import type {
	CustomPlan,
	PlanRegion,
	RegionLayout,
	RegionPreview,
	RequestData,
	Result,
} from './types.ts';
import './region-editor.css';

type Props = {
	settings: RequestData;
	request: NonNullable<ReturnType<typeof useConversion>['requestRegions']>;
	swatches: Result['swatches'];
	bg: Background;
	dark: boolean;
	cancel: () => void;
	done: (plan?: CustomPlan) => void;
};

const summary = (region: PlanRegion) => 'gapMode' in region
	? (region.strategy === 'mixed' ? 'Mixed' : placements[region.gapMode].name + ' Gap') + ' · ' + region.gap.toFixed(1)
	: labels[region.strategy];

type ControlsProps = {
	current: PlanRegion;
	recommended: PlanRegion;
	manual: boolean;
	swatches: Result['swatches'];
	update: (region?: PlanRegion) => void;
	width: number;
};

function Controls({current, recommended, manual, swatches, update, width}: ControlsProps) {
	const {id, paints, box} = current;
	const base = {id, paints, box};
	const modes: Array<'auto' | PlanRegion['strategy']> = paints.length >= 3
		? ['auto', 'union', 'cutout', 'gap', 'mixed']
		: ['auto', 'union', 'cutout', 'gap'];

	function choose(strategy: 'auto' | PlanRegion['strategy']) {
		if (strategy === 'auto') {
			update();
			return;
		}

		const existing = [current, recommended].find(region => region.strategy === strategy);
		if (existing) {
			update(existing);
		} else if (strategy === 'union') {
			update({...base, strategy});
		} else {
			const color = 'color' in current ? current.color : [paints[0]];
			const gap = 'gap' in current ? current.gap : width;
			const gapMode = 'gapMode' in current ? current.gapMode : 'layered';
			if (strategy === 'cutout') {
				update({...base, strategy, color});
			} else if (strategy === 'mixed') {
				update({
					...base, strategy, gap, gapMode, color: color.slice(0, paints.length - 2),
				});
			} else {
				update({
					...base, strategy, gap, gapMode,
				});
			}
		}
	}

	return (
		<div className='box regionSettings'>
			<div className='row'>
				<h2>Region {id + 1}</h2>
				<span className='regionHint'>Auto · {summary(recommended)}</span>
			</div>
			<div className='modes' role='group' aria-label='Region strategy'>
				{modes.map(key => (
					<button
						key={key}
						aria-pressed={key === (manual ? current.strategy : 'auto')}
						disabled={paints.length < 2 && (key === 'cutout' || key === 'gap')}
						onClick={() => {
							choose(key);
						}}
					>
						{key === 'auto' ? 'Auto' : labels[key]}
					</button>
				))}
			</div>
			{current.strategy === 'union' && (
				<p>{paints.length < 2 ? 'This region has one visible paint. Cutout and Gap need at least two.' : 'Keep all visible paints in this region solid.'}</p>
			)}
			{'color' in current && (
				<div className='field'>
					Cutout paint
					<div className='colors' role='group' aria-label='Region cutout paints'>
						{paints.map(key => {
							const isSelected = current.color.includes(key);
							return (
								<button
									key={key}
									className='paint'
									title={swatches[key]?.label ?? key}
									aria-label={'Cut out ' + key}
									aria-pressed={isSelected}
									style={{background: swatches[key]?.swatch ?? key}}
									onClick={() => {
										const color = isSelected
											? current.color.filter(paint => paint !== key)
											: [...current.color, key];
										const max = paints.length - (current.strategy === 'mixed' ? 2 : 1);
										update({...current, color: color.length > max ? [key] : color});
									}}
									disabled={isSelected && current.color.length === 1}
								>
									{isSelected && <Check size={14} strokeWidth={3.5} />}
								</button>
							);
						})}
						<span>{current.color.length === 1 ? current.color[0] : current.color.length + ' selected'}</span>
					</div>
				</div>
			)}
			{'gapMode' in current && (
				<>
					<div className='modeRow'>
						Gap mode
						<div className='modes' role='group' aria-label='Region gap mode'>
							{(['layered', 'centered'] as const).map(mode => (
								<button
									key={mode}
									aria-pressed={current.gapMode === mode}
									title={placements[mode].hint}
									onClick={() => {
										update({...current, gapMode: mode});
									}}
								>
									{placements[mode].name}
								</button>
							))}
						</div>
					</div>
					<label className='range'>
						Gap width
						<input
							type='range'
							min='.1'
							max='3'
							step='.1'
							value={current.gap}
							style={{'--progress': (((current.gap - 0.1) / 2.9) * 100) + '%'} as CSSProperties}
							onChange={event => {
								update({...current, gap: event.target.valueAsNumber});
							}}
						/>
						<output>{current.gap.toFixed(1)} px</output>
					</label>
				</>
			)}
		</div>
	);
}

function ResultPanel({preview, error, pending}: {preview: RegionPreview | undefined; error: string; pending: boolean}) {
	return (
		<div className='panel'>
			<div className='panelTitle'>Result{pending && <LoaderCircle size={16} className='spin' />}</div>
			<div className='stage' aria-busy={pending}>
				{preview && !error && <img className='art' src={svgUrl(preview.svg)} alt='Region result' />}
				{error && <span className='muted'>Adjust the region settings</span>}
			</div>
			<div className='caption regionSizes'>
				{preview && !error && [16, 24, 32].map(size => <img key={size} alt={size + ' px'} width={size} src={svgUrl(preview.svg)} />)}
			</div>
		</div>
	);
}

export function RegionEditor({settings, request, swatches, bg, dark, cancel, done}: Props) {
	const [layout, setLayout] = useState<RegionLayout>();
	const [preview, setPreview] = useState<RegionPreview>();
	const [pending, setPending] = useState(true);
	const [error, setError] = useState('');
	const [selected, select] = useState(0);
	const [hover, highlight] = useState<number>();
	const [overrides, setOverrides] = useState(() => new Map<number, PlanRegion>());
	const heading = useRef<HTMLHeadingElement>(null);
	const list = useRef<HTMLDivElement>(null);
	const initial = useRef<RegionPreview>(undefined);
	useEffect(() => {
		heading.current?.focus();
		return request({edit: settings}, data => {
			if ('error' in data || !data.layout) {
				setPending(false);
				setError('error' in data ? data.error : 'Unable to identify the regions.');
				return;
			}

			initial.current = data.preview;
			const {plan} = data.layout;
			const saved = settings.plan;
			setOverrides(new Map(saved?.editedIds.map(id => [id, saved.regions[id]])));
			select(saved?.editedIds[0] ?? plan.regions.find(region => region.paints.length > 1)?.id ?? 0);
			setLayout(data.layout);
		});
	}, [settings, request]);

	const edited = overrides.size;
	const plan = layout?.plan;
	const draft = useMemo(() => plan && {...plan, regions: plan.regions.map(r => overrides.get(r.id) ?? r)}, [plan, overrides]);
	useEffect(() => {
		if (!draft) {
			return;
		}

		setError('');
		if (!edited) {
			setPreview(initial.current);
			setPending(false);
			return;
		}

		setPending(true);
		let stop: (() => void) | undefined;
		const timer = setTimeout(() => {
			stop = request({edit: settings, draft}, data => {
				setPending(false);
				if ('error' in data) {
					setError(data.error);
				} else {
					setPreview(data.preview);
				}
			});
		}, 70);
		return () => {
			clearTimeout(timer);
			stop?.();
		};
	}, [draft, settings, edited, request]);

	const current = draft?.regions[selected];
	const focus = hover ?? selected;
	const original = (dark && bg === 'dots') || bg === 'dark'
		? layout?.original.replace('<svg ', '<svg color="white" ')
		: layout?.original;
	return (
		<section aria-label='Edit regions' className='regionEditor' onKeyDown={event => {
			if (event.key === 'Escape') {
				cancel();
			}
		}}>
			<div className='row regionBar'>
				<h2 tabIndex={-1} ref={heading}><Scan />Edit regions</h2>
				<div className='group'>
					<button className='plain reset' disabled={!edited} onClick={() => {
						setOverrides(new Map());
					}}><RotateCcw size={14} />Reset all</button>
					<button className='btn' onClick={cancel}>Cancel</button>
					<button className='btn primary' disabled={pending || Boolean(error) || !draft} onClick={() => {
						done(edited && draft ? {...draft, editedIds: Array.from(overrides, ([id]) => id)} : undefined);
					}}>Done</button>
				</div>
			</div>
			{error && <p role='alert' className='regionError'>{error}</p>}
			{!layout && pending && <p role='status'>Analyzing regions…</p>}
			{layout && original && draft && current !== undefined && (
				<>
					<div className={'panels regionCanvases ' + bg}>
						<div className='panel original'>
							<div className='panelTitle'>Original<span className='regionHint'>Region {focus + 1}</span></div>
							<div className='stage'>
								<img className='art' src={svgUrl(original)} alt='Original' draggable={false} />
								<svg viewBox={layout.viewBox} aria-label='Source regions' className='art regionMap'>
									{layout.paths.map((d, id) => (
										<path
											key={id}
											d={d}
											aria-label={'Select region ' + (id + 1)}
											className={id === focus ? 'highlighted' : ''}
											onPointerEnter={event => {
												if (event.pointerType === 'mouse') {
													highlight(id);
												}
											}}
											onPointerLeave={() => {
												highlight(undefined);
											}}
											onClick={() => {
												select(id);
												list.current?.children[id]?.scrollIntoView({block: 'nearest'});
											}}
										/>
									))}
								</svg>
							</div>
							<span className='caption'>Select a region to edit</span>
						</div>
						<ResultPanel preview={preview} error={error} pending={pending} />
					</div>
					<div className='regionTools'>
						<div className='box regionListBox'>
							<h2>Regions <span className='regionHint'>{draft.regions.length}</span></h2>
							<div className='regionList' ref={list}>
								{draft.regions.map(region => (
									<button
										key={region.id}
										aria-pressed={selected === region.id}
										aria-label={'Region ' + (region.id + 1)}
										className={focus === region.id ? 'highlighted' : ''}
										onPointerEnter={event => {
											if (event.pointerType === 'mouse') {
												highlight(region.id);
											}
										}}
										onPointerLeave={() => {
											highlight(undefined);
										}}
										onClick={() => {
											select(region.id);
										}}
									>
										<svg viewBox={layout.viewBox} aria-hidden='true'><path d={layout.paths[region.id]} /></svg>
										<span>Region {region.id + 1}</span>
										<span className='paintDots'>{region.paints.slice(0, 5).map(key => <i key={key} style={{background: swatches[key]?.swatch ?? key}} />)}</span>
										<span>{summary(region)}</span>
										{overrides.has(region.id) && <i className='edited' title='Edited' />}
									</button>
								))}
							</div>
						</div>
						<Controls
							current={current}
							width={settings.gap}
							manual={overrides.has(selected)}
							recommended={layout.plan.regions[selected]}
							swatches={swatches}
							update={region => {
								setOverrides(old => {
									const next = new Map(old);
									if (region) {
										next.set(selected, region);
									} else {
										next.delete(selected);
									}

									return next;
								});
							}}
						/>
					</div>
				</>
			)}
		</section>
	);
}
