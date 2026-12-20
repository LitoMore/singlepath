import {defineConfig} from 'vite';
import {resolve} from './vite.config.ts';

// Library mode embeds both WASM files so consumers need no asset loader.
export default defineConfig({
	resolve,
	publicDir: false,
	build: {
		outDir: '../dist',
		emptyOutDir: false,
		lib: {entry: 'src/browser.ts', formats: ['es'], fileName: () => 'browser.js'},
		license: {fileName: 'browser.LICENSE.md'},
	},
});
