import {fileURLToPath} from 'node:url';
import {build, createServer} from 'vite';

export async function createTestServer() {
	return createServer({
		root: fileURLToPath(new URL('./', import.meta.url)),
		server: {
			host: '127.0.0.1', port: 0, hmr: false, watch: null,
		},
		logLevel: 'error',
	});
}

export async function buildCanvasImport() {
	const bundle = await build({
		configFile: false,
		logLevel: 'silent',
		build: {
			write: false,
			lib: {entry: 'test/canvas-entry.js', formats: ['es']},
		},
	});
	const result = Array.isArray(bundle) ? bundle[0] : bundle;
	if (!('output' in result)) {
		throw new Error('Expected a production bundle.');
	}

	return result;
}
