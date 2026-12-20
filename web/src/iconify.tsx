import {
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import {useVirtualizer} from '@tanstack/react-virtual';
import {Icon, buildIcon, loadIcon} from '@iconify/react';
import {ChevronDown, LoaderCircle, Search} from 'lucide-react';
import './iconify.css';

const api = 'https://api.iconify.design/';
const gap = 8;
const iconHeight = 97;
const minIconWidth = 90;
const featured = [
	'logos:google-icon',
	'ion:planet',
	'ph:butterfly-duotone',
	'twemoji:rocket',
	'lucide:camera',
	'logos:figma',
	'simple-icons:iconify',
	'flat-color-icons:landscape',
	'tabler:bike',
	'logos:slack-icon',
	'mdi:heart-multiple',
	'solar:sun-bold-duotone',
	'noto:fox',
	'ion:headset-outline',
	'logos:chrome',
	'simple-icons:github',
	'icon-park:cube',
	'logos:react',
];

type Collections = Record<string, {name: string}>;
type Collection = {uncategorized?: string[]; categories?: Record<string, string[]>};
type SearchResult = {icons: string[]; limit: number};

function useIconify<T>(path: string, delay = 0) {
	const [result, setResult] = useState<{path: string; data: T}>();
	const [failed, setFailed] = useState(false);
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		setFailed(false);
		if (!path) {
			return;
		}

		const controller = new AbortController();
		const {signal} = controller;
		async function fetchData() {
			try {
				const response = await fetch(api + path, {signal, referrerPolicy: 'no-referrer'});
				if (!response.ok) {
					throw new Error(response.statusText);
				}

				const data = await response.json() as T;
				if (!signal.aborted) {
					setResult({path, data});
				}
			} catch {
				if (!signal.aborted) {
					setFailed(true);
				}
			}
		}

		const timer = setTimeout(() => {
			void fetchData();
		}, delay);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [path, delay, attempt]);

	return {
		data: path === result?.path ? result.data : undefined,
		failed,
		retry() {
			setAttempt(n => n + 1);
		},
	};
}

function resultLabel(icons?: string[], limit?: number) {
	if (!icons) {
		return 'Loading icons…';
	}

	if (icons === featured) {
		return 'Featured icons';
	}

	if (icons.length === limit) {
		return 'First ' + limit + ' matches. Try a more specific name or icon set.';
	}

	return icons.length === 1 ? '1 icon' : icons.length + ' icons';
}

function collectionIcons(collection: Collection, prefix: string) {
	// Icons can appear in more than one category.
	const names = new Set([
		...collection.uncategorized ?? [],
		...Object.values(collection.categories ?? {}).flat(),
	]);
	return [...names].toSorted().map(name => prefix + ':' + name);
}

// Reuse the batched preview data, including any rotation or flip on an alias.
async function loadIconify(id: string) {
	const {body, attributes} = buildIcon(await loadIcon(id));
	const xml = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${attributes.viewBox}">${body}</svg>`;
	return {
		xml,
		name: id.replace(':', '-') + '.svg',
		url: api + id.replace(':', '/') + '.svg',
	};
}

export type IconSource = ReturnType<typeof loadIconify>;

type IconActions = {
	fetching: boolean;
	onPick: (source: IconSource) => void;
};

function IconGrid({icons, fetching, onPick}: IconActions & {icons: string[]}) {
	const viewport = useRef<HTMLDivElement>(null);
	const [columns, setColumns] = useState(6);
	useEffect(() => {
		const observer = new ResizeObserver(([entry]) => {
			const count = Math.floor((entry.contentRect.width + gap) / (minIconWidth + gap));
			setColumns(Math.max(3, Math.min(6, count)));
		});
		observer.observe(viewport.current!);
		return () => {
			observer.disconnect();
		};
	}, []);

	const virtualizer = useVirtualizer({
		count: Math.ceil(icons.length / columns),
		getScrollElement: () => viewport.current,
		estimateSize: () => iconHeight,
		gap,
		overscan: 1,
	});
	const rows = virtualizer.getVirtualItems();
	const visibleIcons = rows.flatMap(({index}) => icons.slice(index * columns, (index + 1) * columns));
	return (
		<div className='iconResults' ref={viewport}>
			<div
				className='iconGrid'
				style={{
					height: virtualizer.getTotalSize(),
					paddingTop: rows[0]?.start ?? 0,
					gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
					gridAutoRows: iconHeight,
					gap,
				}}
			>
				{visibleIcons.map(id => {
					const [set, name] = id.split(':', 2);
					return (
						<button
							key={id}
							title={id}
							aria-label={id}
							disabled={fetching}
							onClick={() => {
								onPick(loadIconify(id));
							}}
						>
							<div className='iconPreview'>
								<Icon icon={id} mode='style' width={30} height={30} />
							</div>
							<span>{name}</span>
							<small>{set}</small>
						</button>
					);
				})}
			</div>
		</div>
	);
}

type PickerProps = IconActions & {
	prefix: string;
	onPrefixChange: (prefix: string) => void;
};

export default function IconifyPicker({prefix, onPrefixChange, fetching, onPick}: PickerProps) {
	const [input, setInput] = useState('');
	const query = input.trim();
	const collections = useIconify<Collections>('collections');
	const sets = useMemo(() => Object.entries(collections.data ?? {})
		.toSorted(([, a], [, b]) => a.name.localeCompare(b.name)), [collections.data]);
	const search = useIconify<SearchResult>(
		query ? 'search?' + new URLSearchParams({query, limit: '128', ...prefix && {prefix}}).toString() : '',
		250,
	);
	const collection = useIconify<Collection>(
		prefix && !query ? 'collection?prefix=' + encodeURIComponent(prefix) : '',
	);
	const results = query ? search : collection;
	const icons = useMemo(() => {
		if (query) {
			return search.data?.icons;
		}

		return prefix ? collection.data && collectionIcons(collection.data, prefix) : featured;
	}, [prefix, query, search.data, collection.data]);

	return (
		<div className='iconifyPicker'>
			<div className='group'>
				<div className='iconSearch'>
					<Search size={16} />
					<input
						type='search'
						autoFocus
						aria-label='Search icons'
						placeholder='Search icons or enter ion:home'
						value={input}
						disabled={fetching}
						onChange={event => {
							setInput(event.target.value);
						}}
					/>
				</div>
				<div className='select'>
					<select
						aria-label='Icon set'
						disabled={fetching || !collections.data}
						value={prefix}
						onChange={event => {
							onPrefixChange(event.target.value);
						}}
					>
						<option value=''>All icon sets</option>
						{sets.map(([id, {name}]) => <option key={id} value={id}>{name}</option>)}
					</select>
					<ChevronDown size={16} />
				</div>
			</div>
			{collections.failed && (
				<div className='group' role='alert'>
					Could not load icon sets.
					<button className='plain' onClick={collections.retry}>Retry</button>
				</div>
			)}
			<div className='group iconStatus' role='status'>
				{fetching && <><LoaderCircle className='spin' />Importing icon…</>}
				{!fetching && !results.failed && resultLabel(icons, search.data?.limit)}
			</div>
			{icons && icons.length > 0
				? (
					<IconGrid
						key={prefix + ':' + query}
						icons={icons}
						fetching={fetching}
						onPick={onPick}
					/>
				)
				: (
					<div className='iconResults'>
						{results.failed && (
							<div className='empty' role='alert'>
								Could not load icons from Iconify.
								<button className='btn' onClick={results.retry}>Retry</button>
							</div>
						)}
						{icons?.length === 0 && <p className='empty'>No icons found. Try another name or icon set.</p>}
					</div>
				)}
		</div>
	);
}
