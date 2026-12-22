// Fails when a page's first download grows past its budget (frontend#863).
// Run: PUBLIC_API_MOCK=off pnpm build && pnpm check:size
//   pnpm check:size --all   lists every page, largest first, and checks the same budget
//
// Over the budget? First find what came in. Most often a page or the root layout now imports a whole
// component for something few players open: load that with `Late` (src/lib/ui/late/). Raise a limit
// only when every player needs the new code on that page, and say why in the PR. When a page gets
// clearly smaller, lower its limit in the same PR. Keep a few KB between the size and the limit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { firstDownload, gzipKb, pageNodes, startFiles } from './first-download.mjs';

/** The most each page may download before it shows: its scripts in KB (1000 bytes), gzipped. */
const BUDGET = { '/account/login': 203, '/': 228 };
/** SvelteKit's first file with what it imports. More than this means other code runs too early. */
const START_BUDGET = 3;

const kit = join(fileURLToPath(new URL('..', import.meta.url)), '.svelte-kit');
const client = join(kit, 'output/client');
let manifest, app;
try {
	manifest = JSON.parse(readFileSync(join(client, '.vite/manifest.json'), 'utf8'));
	app = readFileSync(join(kit, 'generated/build/client-optimized/app.js'), 'utf8');
} catch {
	console.error('No build found. Run PUBLIC_API_MOCK=off pnpm build first.');
	process.exit(1);
}

const read = (file) => readFileSync(join(client, file));
const line = (route, size, files) =>
	`${size.toFixed(1).padStart(6)} KB in ${String(files.length).padStart(3)} files  ${route}`;

if (process.argv.includes('--all')) {
	const pages = [...pageNodes(app).keys()].map((route) => {
		const files = firstDownload(manifest, app, route);
		return { route, files, size: gzipKb(files, read) };
	});
	for (const page of pages.sort((a, b) => b.size - a.size)) {
		console.log(line(page.route, page.size, page.files));
	}
	console.log('');
}

let failed = false;
for (const [route, limit] of Object.entries(BUDGET)) {
	const files = firstDownload(manifest, app, route);
	const size = gzipKb(files, read);
	const over = size > limit;
	failed ||= over;
	console[over ? 'error' : 'log'](
		`${line(route, size, files)}, ${over ? 'OVER' : 'within'} its budget of ${limit} KB`
	);
}
const start = gzipKb(startFiles(manifest), read);
if (start > START_BUDGET) {
	failed = true;
	console.error(
		`SvelteKit's first file imports ${start.toFixed(1)} KB. It must import only the payload and the preload helper (sharedCode in vite.config.ts).`
	);
}
if (failed) {
	console.error('See the top of scripts/check-size.mjs for what to do.');
	process.exit(1);
}
