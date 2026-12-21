import {checkedAreas, orderedPaths, type AreaOptions} from './area-geometry.ts';
import {CanvasPath, canvasContext} from './runtime.ts';

// Both renders can reuse one surface because getImageData copies the pixels.
let context: ReturnType<typeof canvasContext> | undefined;

function render(paths: string[], size: number, width: number) {
	if (context?.canvas.width !== width) {
		context = canvasContext(width);
	}

	context.resetTransform();
	context.clearRect(0, 0, width, width);
	context.scale(width / size, width / size);
	for (const path of paths) {
		context.fill(new CanvasPath(path), 'nonzero');
	}

	return context.getImageData(0, 0, width, width).data;
}

export function splitAreasCanvas(d: string, size = 24, options?: AreaOptions) {
	return orderedPaths(checkedAreas(d, size, render), options);
}
