import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

const path = (relative: string) =>
	fileURLToPath(new URL(relative, import.meta.url));
export default defineConfig({
	plugins: [react()],
	base: './',
	optimizeDeps: {
		include: [
			'svgo/browser',
			'svgpath',
			'saxes',
			'svg-path-bbox',
			'pathkit-wasm',
			'@resvg/resvg-wasm',
		],
	},
	resolve: {
		alias: [
			{find: /^\.\/runtime\.ts$/u, replacement: path('./src/runtime.ts')},
			{find: /^svgo$/u, replacement: 'svgo/browser'},
		],
	},
	server: {fs: {allow: [path('../')]}},
	worker: {format: 'es'},
});
