import type {FlatXoConfig} from 'xo';

const config: FlatXoConfig = [
	{
		files: ['**/*.{ts,tsx}'],
		rules: {
			'@typescript-eslint/strict-boolean-expressions': [
				'error',
				{allowNumber: true, allowString: true, allowNullableString: true},
			],
			// Keep numeric captures and Unicode mode compatible with the browser build.
			'require-unicode-regexp': ['error', {requireFlag: 'u'}],
			'regexp/prefer-named-capture-group': 'off',
			'unicorn/prefer-simple-condition-first': 'off',
			// Keep literal SVG data and XML header patterns intact.
			'@stylistic/max-len': [
				'error',
				{
					code: 200,
					ignoreStrings: true,
					ignoreRegExpLiterals: true,
					ignorePattern: '<path d=',
				},
			],
			'unicorn/max-nested-calls': ['error', {max: 5}],
		},
	},
	{
		files: ['scripts/*.ts', 'web/src/main.tsx'],
		rules: {
			// SVG parsing has many independent validation branches.
			complexity: ['error', 100],
		},
	},
	{
		files: ['scripts/definitions.ts'],
		rules: {'@typescript-eslint/no-dynamic-delete': 'off'},
	},
	{
		files: ['scripts/cutout.ts'],
		rules: {'no-bitwise': 'off'},
	},
	{
		files: ['web/src/runtime.ts', 'web/src/wasm.d.ts'],
		// Match the native canvas and PathKit symbols exactly.
		rules: {
			'@typescript-eslint/naming-convention': 'off',
			'new-cap': 'off',
			'@typescript-eslint/no-restricted-types': 'off',
		},
	},
	{
		files: ['test/**/*.ts'],
		// The same checks run for each input in table-driven tests.
		rules: {'node-test/no-conditional-assertion': 'off'},
	},
	{
		files: ['**/package.json'],
		// The workspace root is also the published CLI. Keep geometry dependencies pinned.
		rules: {
			'package-json/require-private-when-workspaces': 'off',
			'package-json/dependency-version-range': 'off',
		},
	},
	{
		files: ['web/index.html'],
		rules: {'@html-eslint/require-open-graph-protocol': 'off'},
	},
];

export default config;
