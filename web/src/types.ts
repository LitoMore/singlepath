import type {rankTreatments} from '../../scripts/auto.ts';
import type {Area} from '../../scripts/area-order.ts';
import type {
	Strategy,
	GapMode,
	Plan,
	RegionDecision,
} from '../../scripts/types.ts';

export type Profile = 'generic' | 'compact' | 'simple-icons';
export type CustomPlan = Plan & {editedIds: number[]};
export type RequestData = {
	plan?: CustomPlan | undefined;
	isAutomatic: boolean;
	xml: string;
	profile: Profile;
	title: string;
	cutout: string[] | undefined;
	gap: number;
	gapMode: GapMode;
	precision: number;
};
export type Result = {
	auto?: {strategy: Strategy; confidence: string; reason: string};
	gapMode?: GapMode;
	original?: string;
	regions?: RegionDecision[];
	colors: string[];
	swatches: Record<string, {label: string; swatch: string}>;
	cutout: string[];
	count: number;
	viewBox: number[];
	variants: Partial<
		Record<
			Strategy | 'custom',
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
	issues: Partial<Record<Strategy | 'custom', string>>;
};

export {
	type Strategy, type GapMode, type Plan, type PlanRegion,
} from '../../scripts/types.ts';

export type RegionRequest = {edit: RequestData; draft?: Plan};
export type RegionPreview = NonNullable<Result['variants']['custom']>;
export type RegionLayout = {plan: Plan; paths: string[]; viewBox: string; original: string};
export type RegionResult = {preview: RegionPreview; layout?: RegionLayout} | {error: string};

export type AreaRequest = {path: string; size: number; sample?: boolean};
export type AreaResult = {parts: Area[]; samples?: Array<Array<[number, number]>>} | {error: string};

export type StudyRequest = {study: string};
export type Study = {
	analysis: ReturnType<ReturnType<typeof rankTreatments>['analysis']>;
	recommendation: ReturnType<typeof rankTreatments>['recommendation'];
	drafts: Array<{
		name: string;
		strategy: Strategy;
		path: string;
		points: Record<string, number>;
		score: number;
	}>;
};

export type StudyResult = Study | {error: string};
