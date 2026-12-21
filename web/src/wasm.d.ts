declare module 'pathkit-wasm' {
	export type Path = {
		copy(): Path;
		delete(): void;
		setFillType(type: unknown): void;
		simplify(): Path | null;
		transform(matrix: number[]): Path;
		stroke(settings: Record<string, unknown>): Path | null;
		op(other: Path, op: unknown): Path | null;
		toSVGString(): string;
	};
	type Kit = {
		FromSVGString(d: string): Path | null;
		NewPath(): Path;
		StrokeJoin: Record<string, unknown>;
		StrokeCap: Record<string, unknown>;
		FillType: Record<string, unknown>;
		PathOp: Record<string, unknown>;
	};
	export default function init(options: {
		wasmBinary: ArrayBuffer;
	}): Promise<Kit>;
}
