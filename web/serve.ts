import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';

export async function createTestServer() {
	return createServer({
		root: fileURLToPath(new URL('./', import.meta.url)),
		server: {
			host: '127.0.0.1', port: 0, hmr: false, watch: null,
		},
		logLevel: 'error',
	});
}
