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
export const strategies = ['union', 'cutout', 'gap'] as const;
export type Strategy = typeof strategies[number];
export type GapMode = 'centered' | 'layered';

// The CLI supplies unvalidated strings. Conversion narrows them to a Decision.
export type Options = {
	title?: string | undefined;
	monochrome?: boolean;
	strategy?: string;
	color?: string | string[] | undefined;
	suggestCutout?: boolean;
	gap?: number | string | undefined;
	gapMode?: string | undefined;
};
export type Decision = {
	strategy: Strategy;
	color?: string | string[];
	gap?: number;
	gapMode?: GapMode;
};
