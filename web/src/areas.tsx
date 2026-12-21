import {
	useEffect,
	useMemo,
	useState,
	useId,
	type ReactNode,
	type Ref,
} from 'react';
import {
	ChevronDown,
	CircleHelp,
	Copy,
	Download,
} from 'lucide-react';
import {orderAreas, type Area, type AreaOrder} from '../../scripts/area-order.ts';
import {CodeBlock} from './code-block.tsx';
import type {AreaRequest, AreaResult} from './types.ts';

const orders = {
	auto: 'Auto',
	clockwise: 'Clockwise',
	counterclockwise: 'Counterclockwise',
	reading: 'Reading order',
} satisfies Record<AreaOrder, string>;
const palette = [
	'#f45134',
	'#ff8427',
	'#f7ae18',
	'#e6c11e',
	'#94c632',
	'#30bf86',
	'#09aaa8',
	'#2796f4',
	'#4f5aeb',
	'#8b51df',
	'#c845cb',
	'#f43b83',
];

type EditorProps = {
	svg: string;
	size: number;
	name: string;
	notify: (message: string) => void;
	guideRef: Ref<HTMLButtonElement> | undefined;
	showSorting: () => void;
};

type AreasProps = EditorProps & {
	children: ReactNode;
	requestAreas: (request: AreaRequest, receive: (data: AreaResult) => void) => () => void;
	path: string;
	visible: boolean;
	loading: boolean;
};

export function Areas({children, requestAreas, path, visible, loading, ...props}: AreasProps) {
	const [result, setResult] = useState<AreaResult>();
	const {size} = props;
	useEffect(() => visible && !loading && result === undefined
		? requestAreas({path, size}, setResult)
		: undefined, [requestAreas, path, size, visible, loading, result]);

	// Leave the current preview in place during the first split. Keeping both
	// panes mounted preserves the editor and scroll positions across switches.
	return (
		<>
			<div className='outputPane' hidden={visible && Boolean(result)} inert={visible}>
				{children}
			</div>
			{visible && !result && <span className='areaProgress' role='status'>Separating areas…</span>}
			{result && (
				<div className='outputPane areaEditor' hidden={!visible} inert={loading}>
					{'parts' in result
						? <AreaEditor {...props} parts={result.parts} />
						: <p className='areaMessage' role='alert'>{result.error}</p>}
				</div>
			)}
		</>
	);
}

function AreaEditor({parts, svg, size, name, notify, guideRef, showSorting}: EditorProps & {parts: Area[]}) {
	const silhouette = useId();
	const [order, setOrder] = useState<AreaOrder>('auto');
	const ordered = useMemo(() => orderAreas(parts, order), [parts, order]);
	const [selected, select] = useState(ordered[0].id);
	const [hover, highlight] = useState<number>();
	const [colors, setColors] = useState(() => {
		const initial: string[] = [];
		const step = Math.max(1, palette.length / ordered.length);
		for (const [i, part] of ordered.entries()) {
			initial[part.id] = palette[Math.floor(i * step) % palette.length];
		}

		return initial;
	});
	const current = ordered.findIndex(p => p.id === selected) + 1;
	const box = '0 0 ' + size + ' ' + size;
	const outline = useMemo(() => parts.map(p => p.d).join(''), [parts]);
	const colored = useMemo(() => {
		const paths = ordered.map(({d, id}) => `<path fill="${colors[id]}" d="${d}"/>`).join('');
		return svg.replace(/<path d="[^"]+"\/>/u, () => paths);
	}, [svg, colors, ordered]);
	const json = useMemo(() => JSON.stringify(ordered.map(p => p.d), null, 2), [ordered]);

	async function copy(text: string, label: string) {
		try {
			await navigator.clipboard.writeText(text);
			notify(label + ' copied');
		} catch {
			// eslint-disable-next-line no-alert -- Allow manual copying if clipboard permissions are denied.
			globalThis.prompt('Copy ' + label, text);
		}
	}

	return (
		<>
			<div className='areaLayout'>
				<div className='areaPreview'>
					<svg viewBox={box} aria-label='Colored preview'>
						<defs><path id={silhouette} d={outline} /></defs>
						{ordered.map(({id, d}, i) => (
							<path
								key={id}
								d={d}
								fill={colors[id]}
								opacity={hover === undefined || hover === id ? 1 : 0.2}
								onMouseEnter={() => {
									highlight(id);
								}}
								onMouseLeave={() => {
									highlight(undefined);
								}}
								onClick={() => {
									select(id);
								}}
							>
								<title>Area {i + 1}</title>
							</path>
						))}
					</svg>
				</div>
				<div className='areaTiles'>
					{ordered.map(({id, d}, i) => (
						<button
							key={id}
							aria-label={'Area ' + (i + 1)}
							aria-pressed={selected === id}
							onMouseEnter={() => {
								highlight(id);
							}}
							onMouseLeave={() => {
								highlight(undefined);
							}}
							onFocus={() => {
								highlight(id);
							}}
							onBlur={() => {
								highlight(undefined);
							}}
							onClick={() => {
								select(id);
							}}
						>
							<svg viewBox={box} aria-hidden>
								<use href={'#' + silhouette} fill='currentColor' opacity={0.13} />
								<path d={d} fill={colors[id]} />
							</svg>
							<span>{i + 1}</span>
						</button>
					))}
				</div>
			</div>
			<div className='codeBox'>
				<div className='row areaDetails'>
					<div className='group'>
						<strong><span>Area </span>{current} / {parts.length}</strong>
						<label className='areaColor'>
							<input
								type='color'
								aria-label={'Color area ' + current}
								value={colors[selected]}
								onChange={event => {
									setColors(colors.with(selected, event.target.value));
								}}
							/>
							<span>{colors[selected].toUpperCase()}</span>
						</label>
					</div>
					<div className='group'>
						<label className='select'>
							<span>Order</span>
							<select
								aria-label='Order'
								value={order}
								disabled={parts.length === 1}
								onChange={event => {
									setOrder(event.target.value as AreaOrder);
								}}
							>
								{Object.entries(orders).map(([value, label]) => (
									<option key={value} value={value}>{label}</option>
								))}
							</select>
							<ChevronDown />
						</label>
						<button
							ref={guideRef}
							className='areaGuide'
							aria-haspopup='dialog'
							onClick={showSorting}
							data-lesson='sorting'
							aria-label='How sorting works'
							title='How sorting works'
						>
							<CircleHelp size={15} aria-hidden />
							<span>How sorting works</span>
						</button>
						<button className='plain' title='Copy path' aria-label='Copy path' onClick={() => {
							void copy(parts[selected].d, 'Path');
						}}>
							<Copy size={14} /> <span>Copy path</span>
						</button>
					</div>
				</div>
				<CodeBlock key={selected} label='Area path data' text={parts[selected].d} />
			</div>
			<div className='row export'>
				<button className='plain' title='Copy JSON' aria-label='Copy JSON' onClick={() => {
					void copy(json, 'Paths JSON');
				}}>
					<Copy size={15} /> <span>Copy JSON</span>
				</button>
				<div className='group'>
					<a className='btn' download={name + '-areas.json'} href={'data:application/json;charset=utf-8,' + encodeURIComponent(json)}>
						<Download /> Paths JSON
					</a>
					<a className='btn primary' download={name + '-colored.svg'} href={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(colored)}>
						<Download /> Colored SVG
					</a>
				</div>
			</div>
		</>
	);
}
