import type {convert as normalize, Profile} from './dist/index.js';

export {
	analyze, inspect, Review, reference, splitAreas, splitAreasCanvas, validate,
	type AreaOrder, type GapMode, type Options, type Plan, type PlanRegion, type Profile, type Source, type Strategy,
} from './dist/index.js';

export function loadProfile(name?: 'generic' | 'compact' | 'simple-icons'): Profile;

// Browser previews contain raw RGBA pixels.
export function convert(...arguments_: Parameters<typeof normalize>): Omit<ReturnType<typeof normalize>, 'png'> & {
	png: {width: number; height: number; data: Uint8ClampedArray};
};
