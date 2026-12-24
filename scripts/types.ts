import type {Path2D} from './runtime.ts';

export type Attributes = Record<string, string>;
export type SvgNode = {
	name: string;
	attrs: Attributes;
	children: SvgNode[];
	text: string;
};
export type RawGradient = {
	name: string;
	attrs: Attributes;
	stops: Attributes[];
};
export type Gradient = {
	name: string;
	attrs: Record<string, string | number>;
	stops: Array<{color: string; offset: number}>;
};
export type ClipPart = {
	d: string;
	chain: string[];
	rule: string;
	clips: ClipPart[][];
};
export type OpacityGroup = {opacity: number};
export type Part = ClipPart & {
	opacityGroups: OpacityGroup[];
	fillOpacity: number;
	strokeOpacity: number;
	fill: string;
	stroke: string;
	width: number;
	cap: string;
	join: string;
	miterLimit: number;
};
export type Source = {
	parts: Part[];
	colors: string[];
	title: string;
	viewBox: number[];
	elements: Record<string, number>;
	gradients: Partial<Record<string, Gradient>>;
	translucent: Partial<Record<string, {paint: string; opacity: number}>>;
};
export type Layer = {shape: Path2D; color: string};
export type Profile = {
	size: number;
	padding: number;
	precision: number;
	maxPrecision: number;
	requireTitle: boolean;
	encodeUnicode: boolean;
	fit?: string;
	allowExponent?: boolean;
};
export const strategies = ['mixed', 'union', 'cutout', 'gap'] as const;
export type Strategy = typeof strategies[number];
export type GapMode = 'centered' | 'layered';

// The CLI supplies unvalidated strings. Conversion narrows them to a Decision.
export type Options = {
	plan?: Plan;
	title?: string | undefined;
	monochrome?: boolean;
	strategy?: string;
	color?: string | string[] | undefined;
	suggestCutout?: boolean;
	gap?: number | string | undefined;
	gapMode?: string | undefined;
};
export type Region = {
	box: {x: number; y: number; w: number; h: number};
	paints: string[];
};
export type RegionDecision = Region & {id?: number} & (
	| {strategy: 'union'}
	| {strategy: 'cutout'; color: string[]}
	| {strategy: 'gap'; gapMode: GapMode; gap?: number}
	| {strategy: 'mixed'; color: string[]; gapMode: GapMode; gap?: number}
);
export type PlanRegion = Region & {readonly id: number} & (
	| {strategy: 'union'}
	| {strategy: 'cutout'; color: string[]}
	| {strategy: 'gap'; gapMode: GapMode; gap: number}
	| {strategy: 'mixed'; color: string[]; gapMode: GapMode; gap: number}
);
export type Plan = {
	/**
	Identifies the source, profile and original region layout.
	*/
	readonly source: string;
	/**
	Auto's original recommendation. Edit the regions to change the result.
	*/
	readonly strategy: Strategy;
	title: string;
	regions: PlanRegion[];
};
export type Decision = {
	regions?: RegionDecision[];
	strategy: Strategy;
	color?: string | string[];
	gap?: number;
	gapMode?: GapMode;
};
