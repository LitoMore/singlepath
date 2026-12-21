import {splitAreasCanvas as split} from '../../scripts/areas-canvas.ts';
import {dispose} from './runtime.ts';

export function splitAreasCanvas(...arguments_: Parameters<typeof split>) {
	try {
		return split(...arguments_);
	} finally {
		dispose();
	}
}
