import {createRoot} from 'react-dom/client';
import {
	lazy,
	Suspense,
	useState,
	useEffect,
	useRef,
	useMemo,
	useCallback,
	type CSSProperties,
	type RefCallback,
} from 'react';
import {
	ArrowUpRight,
	BookOpen,
	Bot,
	Check,
	ChevronDown,
	ChevronRight,
	ClipboardPaste,
	CodeXml,
	Copy,
	Download,
	FileCode2,
	Link2,
	Globe,
	LoaderCircle,
	Maximize2,
	Moon,
	RotateCcw,
	SlidersHorizontal,
	Sun,
	Upload,
	CircleAlert,
	ShieldCheck,
	CheckCircle2,
} from 'lucide-react';
import {cleanHeader} from '../../scripts/definitions.ts';
import {strategies} from '../../scripts/types.ts';
import {CodeBlock} from './code-block.tsx';
import {CopyGuideLink, copyLink} from './copy-link.tsx';
import {useNotice} from './use-notice.ts';
import {Modal} from './modal.tsx';
import {Areas} from './areas.tsx';
import {PreviewTools, type Background} from './preview-tools.tsx';
import {examples} from './examples.ts';
import type {IconSource} from './iconify.tsx';
import {useConversion} from './use-conversion.ts';
import type {
	GapMode,
	Profile,
	RequestData,
	Strategy,
} from './types.ts';
import './style.css';

const SortingGuide = lazy(async () => import('./sorting-guide.tsx'));
const StrategyGuide = lazy(async () => import('./strategy-guide.tsx'));
const guideHashes = {sorting: '#how-sorting-works', strategy: '#how-strategy-selection-works'};
type Lesson = keyof typeof guideHashes;
const linkedLesson = (hash: string) => (Object.keys(guideHashes) as Lesson[]).find(key => guideHashes[key] === hash);

const IconifyPicker = lazy(async () => {
	try {
		return await import('./iconify.tsx');
	} catch {
		return {default: IconifyUnavailable};
	}
});

function IconifyUnavailable() {
	return <p role='alert'>Could not load the Iconify picker. Reload the page to try again.</p>;
}

type DialogKind =
	'import' | 'paste' | 'url' | 'iconify' | 'guide' | 'skill' | 'zoom' | 'checks' | 'code' | Lesson;
const labels = {
	original: 'Original',
	union: 'Union',
	cutout: 'Cutout',
	gap: 'Gap',
};
const hints = {
	original: 'Source artwork',
	union: 'Merge all shapes',
	cutout: 'Remove selected paints',
	gap: 'Separate colors',
};
const placements = {
	layered: {
		name: 'Layered',
		hint: 'Keep the upper edge and trim the layer below.',
	},
	centered: {
		name: 'Centered',
		hint: 'Trim both sides of each boundary equally.',
	},
} as const;
const profiles = {
	generic: 'Generic',
	'simple-icons': 'Simple Icons',
	compact: 'Compact',
};
const first = Object.keys(examples)[0];
const size = (text: string) => {
	const n = new TextEncoder().encode(text).length;
	return n < 1024 ? n + ' B' : (n / 1024).toFixed(1) + ' KB';
};

const svgUrl = (svg: string) =>
	'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const cleanName = (name: string) => name.replace(/\.svg$/iu, '');
const errorText = (cause: unknown) =>
	cause instanceof Error ? cause.message : String(cause);
function Icon({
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

function IconifyLogo() {
	// Simple Icons, https://api.iconify.design/simple-icons/iconify.svg
	return (
		<svg width='17' height='17' fill='currentColor' viewBox='0 0 24 24' aria-hidden>
			<path d='M2.857 19.429V9.642q.35-.089.67-.295l1.616-1.045v9.984h4.571v2.285H4c-.63 0-1.143-.512-1.143-1.142m7.429-8.572a1.715 1.715 0 1 1 3.43.001a1.715 1.715 0 0 1-3.43 0m-5.143-8V1.143a1.143 1.143 0 0 1 2.286 0v.235zm9.143 15.429h4.571V8.302l1.616 1.045q.32.206.67.295v9.787c0 .63-.512 1.143-1.143 1.143h-5.714Zm-.004-17.028l8.053 5.211a1.144 1.144 0 0 1-1.242 1.919l-8.041-5.203l.19-.123a2.28 2.28 0 0 0 1.04-1.804M11.38.183a1.144 1.144 0 0 1 1.242 1.92L2.907 8.387a1.144 1.144 0 0 1-1.242-1.919Zm2.6 22.103H22c.473 0 .857.384.857.857A.86.86 0 0 1 22 24H2a.86.86 0 0 1-.857-.857c0-.473.384-.857.857-.857h8.02a2.286 2.286 0 0 0 3.96 0m-.836-8.81v7.667a1.143 1.143 0 0 1-2.286 0v-7.667a2.85 2.85 0 0 0 1.143.238c.406 0 .793-.085 1.143-.238' />
		</svg>
	);
}

function GitHub() {
	return (
		<svg
			width='18'
			height='18'
			fill='currentColor'
			viewBox='0 0 24 24'
			aria-hidden
		>
			<path d='M12 .5a12 12 0 0 0-3.8 23.39c.6.11.82-.26.82-.58v-2.24c-3.34.73-4.04-1.42-4.04-1.42-.55-1.39-1.34-1.76-1.34-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.23 1.84 1.23 1.07 1.83 2.81 1.3 3.49.99.11-.77.42-1.3.76-1.6-2.67-.31-5.47-1.33-5.47-5.94 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.11-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.02 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.65.24 2.87.12 3.17a4.62 4.62 0 0 1 1.23 3.22c0 4.62-2.81 5.63-5.49 5.93.43.37.82 1.11.82 2.24v3.3c0 .32.22.7.83.58A12 12 0 0 0 12 .5Z' />
		</svg>
	);
}

function SkillSnippet({
	label,
	text,
	action,
}: {
	label: string;
	text: string;
	action: string;
}) {
	const [status, setStatus] = useState('');
	useEffect(() => {
		if (!status) {
			return;
		}

		const timer = setTimeout(() => {
			setStatus('');
		}, 2500);
		return () => {
			clearTimeout(timer);
		};
	}, [status]);

	async function copy() {
		try {
			await navigator.clipboard.writeText(text);
			setStatus('Copied');
		} catch {
			setStatus('Select the text to copy it manually.');
		}
	}

	return (
		<div className='skillSnippet'>
			<div className='row'>
				<h3>{label}</h3>
				<button
					className='plain'
					aria-label={status === 'Copied' ? 'Copied' : 'Copy ' + action}
					onClick={() => {
						void copy();
					}}
				>
					{status === 'Copied' ? <Check /> : <Copy />}
					{status === 'Copied' ? 'Copied' : 'Copy'}
				</button>
			</div>
			<pre><code>{text}</code></pre>
			{status && status !== 'Copied' && <small role='alert'>{status}</small>}
		</div>
	);
}

function App() {
	const parameters = useMemo(() => new URLSearchParams(location.search), []);
	const startStrategy = strategies.find(s => s === parameters.get('strategy'))
		?? (parameters.has('url') && parameters.get('strategy') !== 'auto' ? 'gap' : 'auto');
	const [file, setFile] = useState({
		name: first,
		xml: examples[first],
		title: '',
		url: '',
	});
	const [profile, setProfile] = useState<Profile>('generic');
	const [title, setTitle] = useState('');
	const [precision, setPrecision] = useState(0);
	const [cutout, setCutout] = useState<string[]>();
	const [gap, setGap] = useState(Math.min(3, Math.max(0.1, Number(parameters.get('gap')) || 0.5)));
	const [manualGap, setGapMode] = useState<GapMode>(
		parameters.get('gapMode') === 'centered'
		|| (!parameters.has('gapMode') && parameters.has('url'))
			? 'centered'
			: 'layered',
	);
	const [selection, setSelection] = useState<Strategy | 'auto'>(startStrategy);
	const isAutomatic = selection === 'auto';
	const [bg, setBg] = useState<Background>('dots');
	const [dark, setDark] = useState(
		() => localStorage.getItem('theme') === 'dark',
	);
	const [codeType, setCodeType] = useState<'SVG' | 'Path data'>('SVG');
	const linked = linkedLesson(location.hash);
	const [modal, open] = useState<DialogKind | undefined>(parameters.has('url') ? 'url' : linked);
	const [isAreasTab, setAreasTab] = useState(modal === 'sorting');
	const lesson = modal === 'sorting' || modal === 'strategy' ? modal : undefined;
	const pendingGuideFocus = useRef<Lesson | undefined>(undefined);
	const focusGuide = useCallback<RefCallback<HTMLButtonElement>>(button => {
		if (!button || pendingGuideFocus.current !== button.dataset.lesson) {
			return;
		}

		pendingGuideFocus.current = undefined;
		button.focus({preventScroll: true});
		button.scrollIntoView({block: 'center'});
	}, []);
	const [iconSet, setIconSet] = useState('');
	const [entry, setEntry] = useState(parameters.get('url') ?? '');
	const [importError, setImportError] = useState('');
	const [fetching, setFetching] = useState(false);
	const [drag, setDrag] = useState(false);
	const [notice, notify] = useNotice();
	const picker = useRef<HTMLInputElement>(null);

	const request = useRef<AbortController>(null);
	const settings = useMemo<RequestData>(
		() => ({
			xml: file.xml,
			title,
			cutout,
			precision,
			gap,
			gapMode: manualGap,
			isAutomatic,
			profile,
		}),
		[file, title, cutout, precision, gap, manualGap, isAutomatic, profile],
	);
	useEffect(() => {
		document.documentElement.dataset.theme = dark ? 'dark' : 'light';
		localStorage.setItem('theme', dark ? 'dark' : 'light');
	}, [dark]);
	const {result, error, loading, clear, requestAreas, requestStudy} = useConversion(settings);
	const strategy = isAutomatic ? result?.auto?.strategy ?? 'union' : selection;
	const gapMode = isAutomatic ? result?.gapMode ?? manualGap : manualGap;
	function choose(value: Strategy, placement = gapMode) {
		setGapMode(placement);
		setSelection(value);
	}

	const selectedPaints =
		cutout?.filter(paint => result?.colors.includes(paint) ?? false)
		?? result?.cutout
		?? [];
	function selectPaints(paints: string[]) {
		if (paints.length === result?.colors.length) {
			notify('Keep at least one paint in the icon.');
			return;
		}

		setCutout(paints);
		choose('cutout');
	}

	const isTitleMissing = profile === 'simple-icons' && !title.trim();
	const active = isTitleMissing ? undefined : result?.variants[strategy];
	const code = (codeType === 'SVG' ? active?.svg : active?.path) ?? '';
	const dimensions = profile === 'compact' ? 16 : 24;
	useEffect(() => {
		function followHash(event: HashChangeEvent) {
			const next = linkedLesson(location.hash);
			if ((!modal || lesson) && next) {
				if (next === 'sorting') {
					setAreasTab(true);
				}

				open(next);
			} else if (lesson && linkedLesson(new URL(event.oldURL).hash) === lesson) {
				pendingGuideFocus.current = lesson;
				open(undefined);
			}
		}

		globalThis.addEventListener('hashchange', followHash);
		return () => {
			globalThis.removeEventListener('hashchange', followHash);
		};
	}, [modal, lesson]);
	const close = () => {
		if (lesson && linked === lesson) {
			history.replaceState(history.state, '', location.pathname + location.search);
			pendingGuideFocus.current = lesson;
		}

		request.current?.abort();
		open(undefined);
		setImportError('');
		setFetching(false);
	};

	function showInput(kind: DialogKind) {
		setEntry('');
		setImportError('');
		open(kind);
	}

	function reset() {
		setGap(0.5);
		setGapMode('layered');
		setPrecision(0);
		setProfile('generic');
		setCutout(undefined);
		setTitle(file.title);
		setSelection('auto');
	}

	function load(xml: string, name: string, url = '') {
		if (new TextEncoder().encode(xml).length > 2_000_000) {
			throw new Error('Choose an SVG smaller than 2 MB.');
		}

		if (!/<svg[\s>]/iu.test(xml)) {
			throw new Error('Enter a complete SVG including the root element.');
		}

		xml = cleanHeader(xml);
		if (/<!doctype|<\?xml-stylesheet/iu.test(xml)) {
			throw new Error(
				'Remove the document type and stylesheet instructions first.',
			);
		}

		const doc = new DOMParser().parseFromString(xml, 'application/xml');
		if (
			doc.documentElement.localName !== 'svg'
			|| doc.querySelector('parsererror')
		) {
			throw new Error('Invalid SVG markup. Check for missing tags or quotes.');
		}

		const label = doc.querySelector('title')?.textContent?.trim() ?? '';
		const isShared = Boolean(url) && modal === 'url' && parameters.get('url') === entry;
		if (isShared) {
			const target = parameters.get('profile');
			if (target && Object.hasOwn(profiles, target)) {
				setProfile(target as Profile);
			}

			const digits = Number(parameters.get('precision'));
			if (Number.isSafeInteger(digits) && digits >= 0 && digits <= 5) {
				setPrecision(digits);
			}

			setTitle(parameters.get('title') ?? label);
		} else {
			setTitle(label);
		}

		setFile({
			name,
			xml,
			title: label,
			url,
		});
		clear();
		const sharedColors = isShared ? parameters.getAll('color') : [];
		setCutout(
			sharedColors.length > 0
				? [...new Set(sharedColors.filter(Boolean))]
				: undefined,
		);
		setSelection(isShared ? startStrategy : 'auto');
		setAreasTab(false);
		setCodeType('SVG');
		close();
	}

	function problem(cause: unknown) {
		setImportError(errorText(cause));
		if (!modal) {
			open('import');
		}
	}

	async function read(input: File) {
		try {
			if (input.size > 2_000_000) {
				throw new Error('Choose an SVG smaller than 2 MB.');
			}

			load(await input.text(), input.name);
		} catch (error_) {
			problem(error_);
		}
	}

	async function submit(icon?: IconSource) {
		const controller = new AbortController();
		request.current = controller;
		setImportError('');
		try {
			if (modal === 'paste') {
				load(entry.trim(), 'pasted.svg');
				return;
			}

			setFetching(true);
			if (icon) {
				const source = await icon;
				if (!controller.signal.aborted) {
					load(source.xml, source.name, source.url);
				}

				return;
			}

			const url = new URL(entry.trim());
			if (!['http:', 'https:'].includes(url.protocol)) {
				throw new Error('Use a public HTTP or HTTPS URL.');
			}

			const response = await fetch(url, {
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
				signal: controller.signal,
			});
			if (!response.ok) {
				throw new Error('Could not load SVG (HTTP ' + response.status + ').');
			}

			if (Number(response.headers.get('content-length')) > 2_000_000) {
				throw new Error('Choose an SVG smaller than 2 MB.');
			}

			const xml = await response.text();
			if (!controller.signal.aborted) {
				const name = url.pathname.endsWith('/') ? 'link.svg' : url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
				load(xml, name, url.href);
			}
		} catch (error_) {
			if (controller.signal.aborted) {
				return;
			}

			problem(
				modal === 'iconify'
					? 'Could not load this icon from Iconify. Try again or choose another icon.'
					: (error_ instanceof TypeError
						? 'Could not read this URL. Check the address or paste the SVG if the host blocks cross-origin requests.'
						: error_),
			);
		} finally {
			if (request.current === controller) {
				setFetching(false);
			}
		}
	}

	useEffect(() => {
		function paste(event: ClipboardEvent) {
			if (
				modal !== undefined
				|| event.target instanceof HTMLInputElement
				|| event.target instanceof HTMLTextAreaElement
			) {
				return;
			}

			const text = event.clipboardData?.getData('text/plain') ?? '';
			if (!/<svg[\s>]/u.test(text)) {
				return;
			}

			event.preventDefault();
			try {
				load(text, 'pasted.svg');
			} catch (error_) {
				problem(error_);
			}
		}

		globalThis.addEventListener('paste', paste);
		return () => {
			globalThis.removeEventListener('paste', paste);
		};
	}, [modal]);
	async function share() {
		const url = new URL(location.pathname, location.origin);
		url.search = new URLSearchParams({
			url: file.url,
			strategy: selection,
			gap: String(gap),
			gapMode,
			precision: String(precision),
			profile,
			title,
		}).toString();
		if (cutout?.length === 0) {
			url.searchParams.append('color', '');
		}

		for (const paint of isAutomatic ? [] : selectedPaints) {
			url.searchParams.append('color', paint);
		}

		await copyLink(url, notify);
	}

	async function copy() {
		try {
			await navigator.clipboard.writeText(code);
			notify(codeType + ' copied');
		} catch {
			open('code');
			notify('Select the code to copy it manually.');
		}
	}

	useEffect(() => {
		if (
			!isAutomatic && (result?.colors.length === 1
				|| (strategy !== 'cutout'
					&& result?.variants.union
					&& !result.variants.cutout
					&& !result.variants.gap))
		) {
			setSelection('union');
		}
	}, [result, strategy, isAutomatic]);
	// An SVG loaded as an image cannot inherit the page's currentColor.
	// Set it on the preview root so explicit fills and gradients stay intact.
	const original = bg === 'dark' || (dark && bg === 'dots')
		? result?.original?.replace('<svg ', '<svg color="white" ')
		: result?.original;
	const panels = (isLarge = false) => (
		<div className={'panels ' + bg + (isLarge ? ' large' : '')}>
			{(['original', ...strategies] as const).map(key => {
				const isOriginal = key === 'original';
				const svg = isOriginal ? original : result?.variants[key]?.svg;
				const isSelected = key === strategy;
				const issue = isOriginal
					? Object.values(result?.issues ?? {})[0]
					: result?.issues[key];
				const body = (
					<>
						<div className='panelTitle'>
							<span>{labels[key]}</span>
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
										{isSelected && <Check size={12} strokeWidth={3.6} />}
									</span>
								)}
						</div>
						<div className='stage'>
							{svg
								? (
									<Icon svg={svg} alt={labels[key]} />
								)
								: (loading
									? (
										<LoaderCircle className='spin' />
									)
									: (
										<span className='muted'>
											{issue ?? (isOriginal ? 'No preview' : 'Requires two paints')}
										</span>
									))}
						</div>
						<span className='caption'>
							{key === 'gap' && svg
								? placements[gapMode].name + ' · ' + gap.toFixed(1) + ' px'
								: hints[key]}
						</span>
					</>
				);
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
	const codeBlock = <CodeBlock text={code} />;
	return (
		<div
			className='app'
			onDragOver={event => {
				event.preventDefault();
				setDrag(true);
			}}
			onDragLeave={event => {
				if (!event.relatedTarget) {
					setDrag(false);
				}
			}}
			onDrop={event => {
				event.preventDefault();
				setDrag(false);
				const dropped = event.dataTransfer.files.item(0);
				if (dropped) {
					void read(dropped);
				}
			}}
		>
			<header>
				<nav className='wrap row'>
					<div className='brand'>
						<img
							width='30'
							src={import.meta.env.BASE_URL + 'mark.svg'}
							alt=''
						/>
						Singlepath
					</div>
					<div className='group'>
						<button
							className='plain skillLink'
							aria-haspopup='dialog'
							onClick={() => {
								open('skill');
							}}
						>
							<Bot />
							AI Skill
						</button>
						<button
							className='plain guideLink'
							aria-label='Guide'
							title='Guide'
							onClick={() => {
								open('guide');
							}}
						>
							<BookOpen />
							Guide
						</button>
						<a
							aria-label='GitHub'
							className='plain github'
							href='https://github.com/LitoMore/singlepath'
							target='_blank'
							rel='noreferrer'
						>
							<GitHub />
							GitHub
							<ArrowUpRight size={14} />
						</a>
						<i className='sep' />
						<button
							className='plain square'
							title='Toggle theme'
							aria-label='Toggle theme'
							onClick={() => {
								setDark(!dark);
							}}
						>
							{dark ? <Sun /> : <Moon />}
						</button>
					</div>
				</nav>
			</header>
			<main className='wrap'>
				<div className='row head'>
					<div>
						<h1>SVG converter</h1>
						<p>Convert an SVG icon to a single monochrome path.</p>
					</div>
					<div className='group actions'>
						<button
							className='btn'
							aria-haspopup='dialog'
							onClick={() => {
								showInput('iconify');
							}}
						>
							<IconifyLogo />
							Pick from Iconify
						</button>
						<button
							className='btn'
							onClick={() => {
								showInput('paste');
							}}
						>
							<ClipboardPaste />
							Paste SVG
						</button>
						<button
							className='btn primary'
							onClick={() => {
								showInput('import');
							}}
						>
							<Upload />
							Import SVG
						</button>
					</div>
				</div>
				<section aria-label='Compare strategies'>
					<div className='row filebar'>
						<div className='group file'>
							<FileCode2 size={18} />
							<button
								title='Change source'
								className='plain filename'
								onClick={() => {
									showInput('import');
								}}
							>
								<strong>{file.name}</strong>
								<ChevronDown size={15} />
							</button>
							<i className='sep' />
							<span>{size(file.xml)}</span>
							{result && (
								<>
									<b>·</b>
									<span>
										{result.count} {result.count === 1 ? 'shape' : 'shapes'}
									</span>
									<b>·</b>
									<span>
										{result.colors.length}{' '}
										{result.colors.length === 1 ? 'paint' : 'paints'}
									</span>
								</>
							)}
							{file.url && (
								<button
									className='square plain'
									title='Copy link with source URL and settings'
									aria-label='Copy link with source URL and settings'
									onClick={() => {
										void share();
									}}
									disabled={loading}
								>
									<Link2 size={15} />
								</button>
							)}
							{loading && <LoaderCircle className='spin' />}
						</div>
						<PreviewTools
							guideRef={modal ? undefined : focusGuide}
							showGuide={() => {
								open('strategy');
							}}
							bg={bg}
							setBg={setBg}
							isAutomatic={isAutomatic}
							auto={result?.auto}
							selection={strategy === 'gap' ? placements[gapMode].name + ' Gap' : labels[strategy]}
							toggleAuto={() => {
								if (isAutomatic) {
									choose(strategy);
								} else {
									setCutout(undefined);
									setSelection('auto');
								}
							}}
							zoom={() => {
								open('zoom');
							}}
						/>
					</div>
					{error
						? (
							<div className='errorBox'>
								<CircleAlert />
								<strong>Couldn’t convert this SVG</strong>
								<p>{error}</p>
								<div className='group'>
									<button
										className='btn'
										onClick={() => {
											setEntry(file.xml);
											open('paste');
										}}
									>
										Edit SVG
									</button>
									<button
										className='btn'
										onClick={() => {
											showInput('import');
										}}
									>
										Change file
									</button>
								</div>
							</div>
						)
						: (
							panels()
						)}
				</section>
				<div className='workspace'>
					<section className='box settings'>
						<div className='row boxHead'>
							<h2>
								<SlidersHorizontal />
								Settings
							</h2>
							<button className='plain reset' onClick={reset}>
								<RotateCcw size={14} />
								Reset
							</button>
						</div>
						<div className='fields'>
							<label className='field'>
								Profile
								<span className='select'>
									<select
										value={profile}
										onChange={event => {
											setProfile(event.target.value as Profile);
										}}
									>
										{Object.entries(profiles).map(([k, v]) => (
											<option value={k} key={k}>
												{v} · {k === 'compact' ? 16 : 24} ×{' '}
												{k === 'compact' ? 16 : 24}
											</option>
										))}
									</select>
									<ChevronDown />
								</span>
							</label>
							{(profile === 'simple-icons' || file.title || title) && (
								<label className='field'>
									Title
									<input
										type='text'
										placeholder='Icon name'
										value={title}
										onChange={event => {
											setTitle(event.target.value);
										}}
									/>
								</label>
							)}
							<label className='field'>
								Precision
								<span className='select'>
									<select
										value={precision}
										onChange={event => {
											setPrecision(Number(event.target.value));
										}}
									>
										<option value={0}>Auto · 3–5 decimals</option>
										{[1, 2, 3, 4, 5].map(n => (
											<option key={n} value={n}>
												{n} decimal{n === 1 ? '' : 's'}
											</option>
										))}
									</select>
									<ChevronDown />
								</span>
							</label>
							<div className='field cutout'>
								<div className='modeRow'>
									<span id='cutout-label'>Cutout paint</span>
									{result && result.colors.length > 1 && (
										<div className='group'>
											<button
												type='button'
												className='plain invert'
												aria-label='Auto-select cutout paints'
												title='Suggest cutouts by outline and color'
												aria-pressed={cutout === undefined}
												onClick={() => {
													setCutout(undefined);
													choose('cutout');
												}}
											>
												Auto-select paints
											</button>
											<button
												type='button'
												className='plain invert'
												aria-label='Invert cutout selection'
												disabled={selectedPaints.length === 0}
												onClick={() => {
													selectPaints(
														result.colors.filter(
															c => !selectedPaints.includes(c),
														),
													);
												}}
											>
												Invert
											</button>
										</div>
									)}
								</div>
								<div
									className='colors'
									role='group'
									aria-labelledby='cutout-label'
								>
									{result?.colors.map(c => (
										<button
											key={c}
											title={'Cut out ' + (result.swatches[c]?.label ?? c)}
											aria-label={'Cut out ' + c}
											aria-pressed={selectedPaints.includes(c)}
											className='paint'
											style={{background: result.swatches[c]?.swatch ?? c}}
											disabled={result.colors.length < 2}
											onClick={() => {
												if (result.colors.length === 2) {
													selectPaints([c]);
												} else {
													selectPaints(
														selectedPaints.includes(c)
															? selectedPaints.filter(p => p !== c)
															: [...selectedPaints, c],
													);
												}
											}}
										>
											{selectedPaints.includes(c) && (
												<Check size={14} strokeWidth={3.5} aria-hidden='true' />
											)}
										</button>
									))}
									<span aria-live='polite'>
										{!result || result.colors.length < 2
											? '—'
											: (selectedPaints.length === 1
												? (result?.swatches[selectedPaints[0]]?.label
													?? selectedPaints[0])
												: selectedPaints.length + ' selected')}
									</span>
								</div>
							</div>
							<div className='field placement'>
								<div className='modeRow'>
									<span>Gap mode</span>
									<div className='modes' role='group' aria-label='Gap mode'>
										{(['layered', 'centered'] as const).map(mode => (
											<button
												type='button'
												key={mode}
												aria-pressed={gapMode === mode}
												disabled={result?.colors.length === 1}
												onClick={() => {
													choose('gap', mode);
												}}
												title={placements[mode].hint}
											>
												{placements[mode].name}
											</button>
										))}
									</div>
								</div>
								<small>{placements[gapMode].hint}</small>
							</div>
							<label className='field gapWidth'>
								Gap width
								<span className='range'>
									<input
										type='range'
										min='.1'
										max='3'
										step='.1'
										value={gap}
										style={
											{
												'--progress': (((gap - 0.1) / 2.9) * 100) + '%',
											} as CSSProperties
										}
										onChange={event => {
											setGap(Number(event.target.value));
											choose('gap');
										}}
										disabled={result?.colors.length === 1}
									/>
									<output>{gap.toFixed(1)} px</output>
								</span>
							</label>
						</div>
					</section>
					<section className='box output'>
						<div className='row boxHead'>
							<h2>
								<CodeXml />
								Output
							</h2>
							{active && (
								<div className='modes' role='group' aria-label='Output view'>
									{(['SVG', 'Path data', 'Areas'] as const).map(tab => (
										<button
											key={tab}
											aria-pressed={tab === (isAreasTab ? 'Areas' : codeType)}
											onClick={() => {
												setAreasTab(tab === 'Areas');
												if (tab !== 'Areas') {
													setCodeType(tab);
												}
											}}
										>
											{tab}
										</button>
									))}
								</div>
							)}
						</div>
						{active && requestAreas
							? (
								<Areas
									key={dimensions + '/' + active.path}
									requestAreas={requestAreas}
									guideRef={modal ? undefined : focusGuide}
									showSorting={() => {
										open('sorting');
									}}
									visible={isAreasTab}
									loading={loading}
									path={active.path}
									svg={active.svg}
									size={dimensions}
									name={cleanName(file.name) + '-' + strategy}
									notify={notify}
								>
									<div className='sizes'>
										{[16, 24, 32, 64].map(n => (
											<div key={n}>
												<div>
													<Icon width={n} svg={active.svg} />
												</div>
												{n}px
											</div>
										))}
									</div>
									<div className='codeBox'>
										<div className='row'>
											<button
												className={'status' + (active.warning ? ' warn' : '')}
												disabled={loading}
												onClick={() => {
													open('checks');
												}}
											>
												<CheckCircle2 size={15} />
												{active.warning ? 'Review bounds' : 'Valid SVG'}
												<ChevronRight size={13} />
											</button>
											<div className='group'>
												<small>{size(code)}</small>
												<button
													className='plain square'
													title='Expand code'
													aria-label='Expand code'
													onClick={() => {
														open('code');
													}}
												>
													<Maximize2 size={15} />
												</button>
											</div>
										</div>
										{codeBlock}
									</div>
									<div className='row export'>
										<span>
											1 path <b>·</b> {dimensions} × {dimensions}
										</span>
										<div className='group'>
											<button
												className='btn'
												disabled={loading}
												onClick={() => {
													void copy();
												}}
											>
												<Copy />
												{codeType === 'SVG' ? 'Copy SVG' : 'Copy path'}
											</button>
											<a
												className='btn primary'
												aria-disabled={loading}
												download={cleanName(file.name) + '-' + strategy + '.svg'}
												href={loading ? undefined : svgUrl(active.svg)}
											>
												<Download />
												Download
											</a>
										</div>
									</div>
								</Areas>
							)
							: (
								<div className='empty'>
									{isTitleMissing
										? 'Enter a title to export a Simple Icons SVG.'
										: (loading
											? 'Converting…'
											: (result?.issues[strategy]
												?? result?.issues.union
												?? 'Choose a valid SVG to preview the output.'))}
								</div>
							)}
					</section>
				</div>
				<footer className='row'>
					<span>
						<ShieldCheck size={15} />
						Processed locally in your browser
					</span>
					<div>
						Singlepath by{' '}
						<a
							href='https://github.com/LitoMore'
							target='_blank'
							rel='noreferrer'
						>
							LitoMore
						</a>, a member of{' '}
						<a
							href='https://simpleicons.org'
							target='_blank'
							rel='noreferrer'
						>
							Simple Icons
						</a>{' '}
						team
					</div>
				</footer>
			</main>
			<input
				ref={picker}
				type='file'
				accept='.svg,image/svg+xml'
				hidden
				onChange={event => {
					const f = event.target.files?.[0];
					if (f) {
						void read(f);
					}

					event.target.value = '';
				}}
			/>
			{drag && (
				<div className='dropOverlay'>
					<Upload />
					Drop your SVG here
				</div>
			)}
			{notice && (
				<div className='toast' role='status'>
					{notice}
				</div>
			)}
			{modal && (
				<Modal
					action={lesson && <CopyGuideLink hash={guideHashes[lesson]} />}
					title={
						{
							import: 'Import SVG',
							paste: 'Paste SVG',
							iconify: 'Pick from Iconify',
							url: 'Import from URL',
							guide: 'Quick guide',
							sorting: 'How sorting works',
							strategy: 'How strategy selection works',
							skill: 'Use Singlepath with an AI agent',
							zoom: 'Compare strategies',
							checks: 'Validation details',
							code: codeType,
						}[modal]
					}
					className={lesson ? 'sorting' : (modal === 'zoom' || modal === 'code' ? 'wide' : '')}
					onClose={close}
				>
					{lesson && (
						<Suspense fallback={<p role='status'>Loading examples…</p>}>
							{!requestAreas && error
								? <p role='alert'>The SVG engine is unavailable. Reload the page to try again.</p>
								: (lesson === 'sorting'
									? <SortingGuide requestAreas={requestAreas} shouldAutoPlay={linked === lesson} />
									: <StrategyGuide requestStudy={requestStudy} shouldAutoPlay={linked === lesson} />)}
						</Suspense>
					)}
					{modal === 'iconify' && (
						<Suspense fallback={
							<div className='empty' role='status'>
								<LoaderCircle className='spin' />
								Loading Iconify…
							</div>
						}>
							<IconifyPicker
								prefix={iconSet}
								onPrefixChange={setIconSet}
								fetching={fetching}
								onPick={source => {
									void submit(source);
								}}
							/>
						</Suspense>
					)}
					{['import', 'paste', 'url'].includes(modal) && (
						<>
							<div className='tabs inputTabs'>
								{(['import', 'paste', 'url'] as const).map((m, i) => (
									<button
										key={m}
										aria-pressed={m === modal}
										className='plain'
										onClick={() => {
											showInput(m);
										}}
										disabled={fetching}
									>
										{[<Upload />, <CodeXml />, <Globe />][i]}
										{['File', 'Code', 'URL'][i]}
									</button>
								))}
							</div>
							{modal === 'import'
								? (
									<>
										<button
											className='dropzone'
											onClick={() => picker.current?.click()}
										>
											<Upload size={26} />
											<strong>Drop an SVG or browse files</strong>
											<small>SVG up to 2 MB</small>
										</button>
										<h3>Try an example</h3>
										<div className='examples'>
											{Object.entries(examples).map(([name, xml]) => (
												<button
													key={name}
													onClick={() => {
														load(xml, name);
													}}
												>
													<Icon svg={xml} width={34} />
													{cleanName(name)}
												</button>
											))}
										</div>
									</>
								)
								: (
									<form
										onSubmit={event => {
											event.preventDefault();
											void submit();
										}}
									>
										{modal === 'paste'
											? (
												<textarea
													spellCheck={false}
													aria-label='SVG markup'
													autoFocus
													required
													value={entry}
													onChange={event => {
														setEntry(event.target.value);
													}}
													placeholder='<svg …>…</svg>'
												/>
											)
											: (
												<input
													aria-label='SVG URL'
													type='url'
													required
													autoFocus
													placeholder='https://example.com/icon.svg'
													value={entry}
													onChange={event => {
														setEntry(event.target.value);
													}}
												/>
											)}
										<button className='btn primary' disabled={fetching}>
											{fetching ? 'Loading…' : 'Import SVG'}
										</button>
									</form>
								)}
						</>
					)}
					{importError && (
						<p className='error' role='alert'>
							{importError}
						</p>
					)}
					{modal === 'zoom' && panels(true)}
					{modal === 'code' && (
						<>
							{codeBlock}
							<button
								className='btn primary'
								onClick={() => {
									void copy();
								}}
							>
								<Copy />
								Copy {codeType}
							</button>
						</>
					)}
					{modal === 'checks' && active && (
						<div className='prose'>
							<p>
								Checked against the {profiles[profile]} profile. Review small
								details before exporting.
							</p>
							{active.warning && <p>{active.warning}</p>}
							{[
								'One filled path',
								dimensions + ' × ' + dimensions + ' viewBox, centered',
								active.precision + ' decimal places maximum',
								'Visible fill at 512 px',
							].map(x => (
								<div key={x}>
									<Check /> {x}
								</div>
							))}
							<p>
								Alpha difference from source{' '}
								<strong>{(active.difference * 100).toFixed(3)}%</strong>
							</p>
							<p>
								Conversion error{' '}
								<strong>{(active.optimization * 100).toFixed(3)}%</strong>{' '}
								(limit 0.5%)
							</p>
							<p>
								The source difference includes changes in opacity, cutouts and gaps.
								The error limit applies to the chosen solid design.
							</p>
						</div>
					)}
					{modal === 'skill' && (
						<div className='skill'>
							<p>
								The Singlepath skill lets your AI agent convert SVGs, compare
								monochrome versions and flag details that disappear at small sizes.
								It can also split disconnected areas for recoloring.
							</p>
							<SkillSnippet
								label='Install in your project'
								action='install command'
								text='npx skills add LitoMore/singlepath'
							/>
							<p className='muted'>
								Run in your project folder with Node.js 22.18 or later.
							</p>
							<SkillSnippet
								label='Try a prompt'
								action='prompt'
								text='Use $singlepath to convert icon.svg to one monochrome path. Compare Union, Cutout and Gap at 16 px and show me which details change.'
							/>
							<a
								className='plain'
								href='https://github.com/LitoMore/singlepath/blob/main/SKILL.md'
								target='_blank'
								rel='noreferrer'
							>
								Read SKILL.md on GitHub
								<ArrowUpRight size={15} />
							</a>
						</div>
					)}
					{modal === 'guide' && (
						<div className='prose'>
							<p>
								Pick an icon from Iconify, drag in an SVG, paste its markup, or load a public SVG URL. Use
								static paths and shapes with solid colors or opaque gradients.
								Supported strokes are outlined automatically.
								Zero opacity is invisible. Different opacity levels are separate
								paints. The original shows transparency and the output uses solid fill.
								Each linear or radial gradient counts as one paint in Cutout and
								Gap. Local references, clipping paths and common export
								attributes are handled automatically. Expand text, masks and
								complex styles first.
							</p>
							<h3>Choose a treatment</h3>
							<p>
								Auto-select strategy compares Union, Cutout and Gap at 16 and 24 px. Choose a preview to switch to manual selection.
								Try the duotone camera in Import SVG. Cut out the 20% fill to keep
								the lens and outline. Compare them with the solid Union preview.
							</p>
							<p>
								<strong>Union</strong> merges all filled regions. Color
								boundaries disappear.
							</p>
							<p>
								<strong>Cutout</strong> removes the visible parts of all
								selected paints at once. Auto-select paints starts with enclosed paints and
								looks for matching shades along the edge of a contrasting
								background. Click swatches to toggle them or use Invert to swap
								the paints you keep and remove. Leave at least one paint
								visible.
							</p>
							<p>
								<strong>Gap</strong> separates colors with transparent space.
								Use Layered for stacked shapes. The last paint in SVG drawing
								order keeps its edge and cuts the full gap into the layer below.
								Centered takes half the width from each side. Check thin details
								at the smallest preview size.
							</p>
							<h3>Color areas</h3>
							<p>
								In Areas, select a thumbnail or click the preview to change a fill
								or copy a path. Auto numbers regular rings clockwise from the top
								and reads other layouts by row. Open <strong>How sorting works</strong>{' '}
								next to Order to see the steps.
							</p>
							<p>
								Changing the order keeps colors on their shapes. Download <strong>Colored SVG</strong>{' '}
								to save them. Paths JSON contains only the ordered path strings.
								Shared links omit area colors and order. SVG and Path data keep the single path.
							</p>
							<h3>Export</h3>
							<p>
								Pick a profile and precision. Simple Icons requires a title.
								Review the result, then copy the code or download the SVG.
								Validation covers the file format and geometry. The destination
								library may have extra checks.
							</p>
						</div>
					)}
				</Modal>
			)}
		</div>
	);
}

createRoot(document.querySelector('#root')!).render(<App />);
