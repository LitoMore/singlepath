// Centers and radii in the fitted 24-unit viewBox. The masks set the order
// of the reveals, while the actual openings come from the converted paths.
export type Sequence = {
	label: string;
	boundaries: string;
	decision: string;
	openings: Array<[start: number, x: number, y: number, rx: number, ry: number]>;
	gap?: 'wings' | 'grips' | undefined;
};

export const sequences: Sequence[] = [
	{
		label: 'Ladybug',
		boundaries: 'Each spot has a closed edge. Follow the two shades of red to see where the wings meet each other and the head.',
		decision: 'Cutout opens all six spots. Layered Gap draws an arc below the head, then separates the two wings down the middle.',
		openings: [
			[0.16, 7.9, 10.8, 2, 2],
			[0.22, 16.1, 10.8, 2, 2],
			[0.29, 4.5, 15.2, 2, 2],
			[0.35, 19.5, 15.2, 2, 2],
			[0.42, 8.4, 19.4, 2.3, 2.3],
			[0.48, 15.6, 19.4, 2.3, 2.3],
		],
		gap: 'wings',
	},
	{
		label: 'Mushroom',
		boundaries: 'The red cap surrounds the spots. The golden stem surrounds the eyes and smile. Only the edge between cap and stem reaches the outline.',
		decision: 'Cutout opens the three spots, then the eyes and smile. Layered Gap trims the top of the stem so the cap keeps its curved edge.',
		openings: [
			[0.16, 12, 5.2, 3.2, 3.2],
			[0.24, 4.4, 9.1, 2.2, 2.2],
			[0.24, 19.6, 9.1, 2.2, 2.2],
			[0.36, 8.1, 18.1, 1.2, 1.9],
			[0.36, 15.9, 18.1, 1.2, 1.9],
			[0.46, 12, 19.6, 2.4, 1.6],
		],
	},
	{
		label: 'Gamepad',
		boundaries: 'The controls sit inside the purple faceplate. Its two lower curves meet the darker grips at the outline.',
		decision: 'Cutout opens the directional pad and buttons. Layered Gap follows the underside of the faceplate to separate the grips.',
		openings: [
			[0.16, 6.3, 9.5, 3.5, 3.5],
			[0.28, 12, 11, 1.9, 1],
			[0.36, 16.5, 10.8, 1.8, 1.8],
			[0.46, 19.2, 8.3, 1.8, 1.8],
		],
		gap: 'grips',
	},
	{
		label: 'Camera',
		boundaries: 'The lens ring crosses the two body colors. Follow the horizontal edge on either side of the lens to the outline.',
		decision: 'Cutout opens the flash, lens ring and reflection. The lens center stays solid. Layered Gap separates the two bands of the camera body.',
		openings: [
			[0.16, 20.3, 7.7, 2.1, 1.3],
			[0.28, 12, 13.4, 6.4, 6.4],
		],
	},
	{
		label: 'Fox',
		boundaries: 'The eyes, nose, smile and whiskers sit inside the face. The cheek boundary runs all the way to the outline. Toggle Shared edges to see both kinds of detail.',
		decision: 'The whole face is one connected region. Cutout opens the inner ears, eyes, nose, smile and whiskers. The eye highlights stay solid. Layered Gap then separates the pale brows and cheeks from the orange fur.',
		openings: [
			[0.16, 5.3, 7, 4.7, 6],
			[0.16, 18.7, 7, 4.7, 6],
			[0.25, 7.7, 15.8, 2.7, 2.9],
			[0.25, 16.3, 15.8, 2.7, 2.9],
			[0.34, 12, 18.2, 1.6, 1.3],
			[0.41, 12, 20.3, 2.7, 1.5],
			[0.48, 5.5, 19.6, 2.9, 1.5],
			[0.48, 18.5, 19.6, 2.9, 1.5],
		],
	},
];
