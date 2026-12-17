import {useState, useRef, useEffect} from 'react';
import type {RequestData, Result} from './types.ts';

export function useConversion(settings: RequestData) {
	const [result, setResult] = useState<Result>();
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(true);
	const [ready, setReady] = useState(false);
	const [failed, restart] = useState(0);
	const worker = useRef<Worker>(null);
	useEffect(() => {
		const w = new Worker(new URL('engine.ts', import.meta.url), {
			type: 'module',
		});
		worker.current = w;
		const startup = setTimeout(() => {
			w.terminate();
			worker.current = null;
			setLoading(false);
			setError(
				'The conversion engine took too long to start. Reload to try again.',
			);
		}, 20_000);
		w.addEventListener('message', () => {
			clearTimeout(startup);
			setReady(true);
		});

		w.addEventListener('error', event => {
			clearTimeout(startup);
			setError(event.message || 'The local SVG engine could not start.');
			setResult(undefined);
			setLoading(false);
			worker.current = null;
		});

		return () => {
			clearTimeout(startup);
			setReady(false);
			w.terminate();
		};
	}, [failed]);
	useEffect(() => {
		const w = worker.current;
		if (!w || !ready) {
			return;
		}

		setLoading(true);
		setError('');
		let timeout: ReturnType<typeof setTimeout>;
		let port: MessagePort | undefined;
		const task = setTimeout(() => {
			const channel = new MessageChannel();
			port = channel.port1;
			channel.port1.addEventListener('message', ({data}: MessageEvent<Result & {error?: string}>) => {
				clearTimeout(timeout);
				setLoading(false);
				setError(data.error ?? '');
				setResult(data.error ? undefined : data);
				channel.port1.close();
			});
			channel.port1.start();

			w.postMessage(settings, [channel.port2]);
			timeout = setTimeout(() => {
				w.terminate();
				worker.current = null;
				setResult(undefined);
				setError('Conversion timed out. Try a simpler SVG.');
				setLoading(false);
			}, 20_000);
		}, 80);
		return () => {
			clearTimeout(task);
			clearTimeout(timeout);
			port?.close();
		};
	}, [settings, failed, ready]);

	function clear() {
		setResult(undefined);
		setError('');
		setLoading(true);
		if (worker.current) {
			return;
		}

		setReady(false);
		restart(n => n + 1);
	}

	return {
		result,
		error,
		loading,
		clear,
	};
}
