import {checkedAreas, orderedPaths, type AreaOptions} from './area-geometry.ts';
import {pixels} from './compare.ts';
import {ns} from './input.ts';

function render(paths: string[], size: number, width: number) {
	const svg = `<svg xmlns="${ns}" viewBox="0 0 ${size} ${size}">`
		+ paths.map(data => `<path d="${data}"/>`).join('')
		+ '</svg>';
	return pixels(svg, width);
}

export function splitGeometry(d: string, size = 24) {
	return checkedAreas(d, size, render);
}

export function splitAreas(d: string, size = 24, options?: AreaOptions) {
	return orderedPaths(splitGeometry(d, size), options);
}
