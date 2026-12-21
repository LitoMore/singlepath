import {defineConfig} from 'vite';
import {resolve} from './vite.config.ts';

// Claim the Canvas dependency tree (including PathKit) first. The other
// module can then reuse it while keeping resvg initialization separate.
export default defineConfig({
	resolve,
	publicDir: false,
	build: {
		outDir: '../dist',
		emptyOutDir: false,
		lib: {entry: 'src/browser-entry.ts', formats: ['es'], fileName: () => 'browser.js'},
		rolldownOptions: {
			output: {
				chunkFileNames: 'browser-[name].js',
				codeSplitting: {
					groups: [
						{name: 'canvas', test: /\/browser-canvas\.ts$/u, priority: 1},
						{name: 'full', test: /\/browser\.ts$/u},
					],
				},
			},
		},
		license: {fileName: 'browser.LICENSE.md'},
	},
});
