import {
	analyze as plan,
	convert as normalize,
	splitAreas as split,
	type Options,
	type Profile,
} from '../../scripts/index.ts';
import generic from '../../profiles/generic.json';
import compact from '../../profiles/compact.json';
import simple from '../../profiles/simple-icons.json';
import {dispose} from './runtime.ts';

export {
	inspect, Review, validate, reference,
} from '../../scripts/index.ts';

const profiles = {generic, compact, 'simple-icons': simple};

export function loadProfile(name: keyof typeof profiles = 'generic'): Profile {
	if (!Object.hasOwn(profiles, name)) {
		throw new Error('Choose a bundled profile: generic, compact or simple-icons.');
	}

	return {...profiles[name]};
}

export function analyze(...arguments_: Parameters<typeof plan>) {
	try {
		return plan(...arguments_);
	} finally {
		dispose();
	}
}

export function convert(xml: string, profile: Profile, options?: Options) {
	try {
		return normalize(xml, profile, options);
	} finally {
		dispose();
	}
}

export function splitAreas(...arguments_: Parameters<typeof split>) {
	try {
		return split(...arguments_);
	} finally {
		dispose();
	}
}
