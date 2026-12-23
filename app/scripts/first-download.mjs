// Works out what a page downloads before it shows (frontend#863), from the build's own manifest:
// SvelteKit's entry files, the root layout and root error page, the page's own layouts and the page,
// with everything they import statically. Code behind an `import()` is not counted: it comes later.
// scripts/check-size.mjs compares the result with the budget.
import { gzipSync } from 'node:zlib';

/** The root layout and the root error page. SvelteKit waits for both before it draws anything. */
const ROOT_NODES = [0, 1];

/**
 * Each page's own nodes: its layouts, then the page. Read from the `dictionary` SvelteKit writes in
 * its generated client app, such as `"/account/login": [8,[2]]`.
 * @param {string} app
 * @returns {Map<string, number[]>}
 */
export function pageNodes(app) {
	const start = app.indexOf('dictionary = {');
	const text = start < 0 ? '' : app.slice(start, app.indexOf('};', start));
	const pages = new Map();
	for (const [, route, page, layouts = ''] of text.matchAll(
		/"(\/[^"]*)":\s*\[~?(-?\d+)(?:,\s*\[([\d,\s]*)\])?/g
	)) {
		pages.set(route, [...layouts.split(',').filter((id) => id.trim()), page].map(Number));
	}
	return pages;
}

/**
 * The one key that ends in `suffix`. Throws when there is none, so a check never passes on nothing.
 * @param {Record<string, unknown>} manifest
 * @param {string} suffix
 */
function keyOf(manifest, suffix) {
	const found = Object.keys(manifest).filter((key) => key.endsWith(suffix));
	if (found.length !== 1)
		throw new Error(`Expected one ${suffix} in the manifest, not ${found.length}.`);
	return found[0];
}

/**
 * The script files `keys` need, each once.
 * @param {Record<string, { file: string, imports?: string[] }>} manifest
 * @param {string[]} keys
 * @returns {string[]}
 */
export function filesOf(manifest, keys) {
	const seen = new Set();
	/** @param {string} key */
	const visit = (key) => {
		if (seen.has(key)) return;
		seen.add(key);
		if (!manifest[key]) throw new Error(`The manifest has no ${key}.`);
		for (const next of manifest[key].imports ?? []) visit(next);
	};
	keys.forEach(visit);
	return [...new Set([...seen].map((key) => manifest[key].file))].filter((file) =>
		file.endsWith('.js')
	);
}

/**
 * The script files the page at `route` downloads before it shows.
 * @param {Record<string, { file: string, imports?: string[] }>} manifest
 * @param {string} app
 * @param {string} route
 */
export function firstDownload(manifest, app, route) {
	const nodes = pageNodes(app).get(route);
	if (!nodes) throw new Error(`The build has no page ${route}.`);
	return filesOf(manifest, [
		// `client-entry.js` is behind an import(), but nothing starts without it.
		keyOf(manifest, 'runtime/client/entry.js'),
		keyOf(manifest, 'runtime/client/client-entry.js'),
		keyOf(manifest, 'client-optimized/app.js'),
		...[...ROOT_NODES, ...nodes].map((id) => keyOf(manifest, `client-optimized/nodes/${id}.js`))
	]);
}

/**
 * The size of `files` as the browser gets them: each compressed on its own, in KB (1000 bytes).
 * @param {string[]} files
 * @param {(file: string) => Uint8Array} read
 */
export const gzipKb = (files, read) =>
	files.reduce((sum, file) => sum + gzipSync(read(file)).length, 0) / 1000;

/**
 * SvelteKit's first file, alone. It must run before any other code (`sharedCode` in vite.config.ts).
 * @param {Record<string, { file: string, imports?: string[] }>} manifest
 */
export const startFiles = (manifest) =>
	filesOf(manifest, [keyOf(manifest, 'runtime/client/entry.js')]);
