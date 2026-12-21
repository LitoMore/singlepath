import {convert as convertSvg} from './convert.ts';
import type {
	GapMode,
	Options as RawOptions,
	Profile,
	Strategy,
} from './types.ts';

export {reference} from './compare.ts';
export type {AreaOrder} from './area-order.ts';
export {splitAreas} from './areas.ts';
export {splitAreasCanvas} from './areas-canvas.ts';
export {inspect, Review} from './input.ts';
export {loadProfile, validate} from './profile.ts';
export type {
	GapMode, Profile, Source, Strategy,
} from './types.ts';

// CLI arguments arrive as strings. API callers can check these values at compile time.
export type Options = Omit<RawOptions, 'strategy' | 'gapMode' | 'gap'> & {
	/**
	Defaults to 'auto'. The monochrome alias selects 'union'.
	 */
	strategy?: Strategy | 'auto';
	gapMode?: GapMode;
	gap?: number;
};

export const convert: (
	xml: string,
	profile: Profile,
	options?: Options,
) => ReturnType<typeof convertSvg> = convertSvg;
