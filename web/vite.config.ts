import {fileURLToPath} from 'node:url';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

const path = (relative: string) =>
	fileURLToPath(new URL(relative, import.meta.url));
export const resolve = {
	alias: [
		{find: /^\.\/runtime\.ts$/u, replacement: path('./src/runtime.ts')},
		{find: /^\.\/renderer\.ts$/u, replacement: path('./src/renderer.ts')},
		{find: /^svgo$/u, replacement: 'svgo/browser'},
	],
};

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
	resolve,
	server: {fs: {allow: [path('../')]}},
	worker: {format: 'es'},
});
