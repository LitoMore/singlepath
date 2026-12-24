import bloom from '../../fixtures/bloom.svg?raw';
import launch from '../../fixtures/launch.svg?raw';
import ladybug from '../../fixtures/ladybug.svg?raw';
import mushroom from '../../fixtures/mushroom.svg?raw';
import gamepad from '../../fixtures/gamepad.svg?raw';
import camera from '../../fixtures/camera.svg?raw';
import fox from '../../fixtures/fox.svg?raw';
import layers from '../../fixtures/layers.svg?raw';
import clipped from '../../fixtures/clipped.svg?raw';
import ring from '../../fixtures/ring.svg?raw';
import inset from '../../fixtures/inset.svg?raw';
import two from '../../fixtures/two-colors.svg?raw';
import duotone from '../../fixtures/duotone.svg?raw';

export const defaultExample = {name: 'launch.svg', title: 'Launch', xml: launch};

export const examples: Record<string, string> = {
	[defaultExample.name]: defaultExample.xml,
	'ladybug.svg': ladybug,
	'mushroom.svg': mushroom,
	'gamepad.svg': gamepad,
	'camera.svg': camera,
	'fox.svg': fox,
	'layers.svg': layers,
	'bloom.svg': bloom,
	'clipped.svg': clipped,
	'shield.svg': inset,
	'ring.svg': ring,
	'orbit.svg': two,
	'duotone.svg': duotone,
};
