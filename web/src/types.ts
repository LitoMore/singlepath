import type {Area} from '../../scripts/area-order.ts';
import type {Strategy, GapMode} from '../../scripts/types.ts';

export type Profile = 'generic' | 'compact' | 'simple-icons';
export type RequestData = {
	xml: string;
	profile: Profile;
	title: string;
	cutout: string[] | undefined;
	gap: number;
	gapMode: GapMode;
	precision: number;
};
export type Result = {
	original?: string;
	colors: string[];
	swatches: Record<string, {label: string; swatch: string}>;
	cutout: string[];
	count: number;
	viewBox: number[];
	variants: Partial<
		Record<
			Strategy,
			{
				svg: string;
				path: string;
				difference: number;
				precision: number;
				optimization: number;
				warning: string | undefined;
			}
		>
	>;
	issues: Partial<Record<Strategy, string>>;
};

export {type Strategy, type GapMode} from '../../scripts/types.ts';

export type AreaRequest = {path: string; size: number; sample?: boolean};
export type AreaResult = {parts: Area[]; samples?: Array<Array<[number, number]>>} | {error: string};
