import { describe, expect, it } from 'vitest';
import {
	filesOf,
	firstDownload,
	gzipKb,
	pageNodes,
	startFiles
} from '../scripts/first-download.mjs';

// The size check (`pnpm check:size`) on a small made-up build.
const app = `export const nodes = [];
export const dictionary = {
		"/": [6],
		"/account/login": [8,[2]],
		"/players/[code]": [~40,[2,3]]
	};
export const hooks = { "/not-a-page": [1] };`;

const nodes = '.svelte-kit/generated/build/client-optimized/nodes';
const manifest = {
	'kit/runtime/client/entry.js': { file: 'start.js', imports: ['_payload.js'] },
	'_payload.js': { file: 'payload.js' },
	'kit/runtime/client/client-entry.js': { file: 'client.js', imports: ['_core.js'] },
	'.svelte-kit/generated/build/client-optimized/app.js': { file: 'app.js', imports: ['_core.js'] },
	// Two files that import each other.
	'_core.js': { file: 'core.js', imports: ['_loop.js'] },
	'_loop.js': { file: 'loop.js', imports: ['_core.js'] },
	[`${nodes}/0.js`]: { file: '0.js', imports: ['_core.js'], dynamicImports: ['src/dialog.svelte'] },
	[`${nodes}/1.js`]: { file: '1.js' },
	[`${nodes}/2.js`]: { file: '2.js' },
	[`${nodes}/6.js`]: { file: '6.js', imports: ['_style.css'] },
	[`${nodes}/8.js`]: { file: '8.js', imports: ['_core.js'] },
	'_style.css': { file: 'style.css' },
	'src/dialog.svelte': { file: 'dialog.js' }
};

const SHARED = [
	'0.js',
	'1.js',
	'app.js',
	'client.js',
	'core.js',
	'loop.js',
	'payload.js',
	'start.js'
];

describe('the first download', () => {
	it("reads each page's layouts and node, and nothing after the dictionary", () => {
		expect([...pageNodes(app)]).toEqual([
			['/', [6]],
			['/account/login', [2, 8]],
			['/players/[code]', [2, 3, 40]]
		]);
	});

	it('counts the entry, the root layout and error page, and the page, each file once', () => {
		expect(firstDownload(manifest, app, '/').sort()).toEqual([...SHARED, '6.js'].sort());
	});

	it("counts the page's own layouts, and leaves out code behind an import()", () => {
		const files = firstDownload(manifest, app, '/account/login');
		expect(files.sort()).toEqual([...SHARED, '2.js', '8.js'].sort());
		expect(files).not.toContain('dialog.js');
	});

	it('fails on a page or a file the build does not have, instead of counting nothing', () => {
		expect(() => firstDownload(manifest, app, '/gone')).toThrow('no page /gone');
		expect(() => firstDownload(manifest, '', '/')).toThrow('no page /');
		expect(() => filesOf(manifest, ['_gone.js'])).toThrow('no _gone.js');
		expect(() => firstDownload({}, app, '/')).toThrow('Expected one');
	});

	it("follows SvelteKit's first file alone", () => {
		expect(startFiles(manifest)).toEqual(['start.js', 'payload.js']);
	});

	it('adds up the compressed size of each file', () => {
		const one = gzipKb(['a.js'], () => new Uint8Array(5000));
		expect(one).toBeLessThan(0.1);
		expect(gzipKb(['a.js', 'b.js'], () => new Uint8Array(5000))).toBeCloseTo(one * 2);
	});
});
