import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { browserProvider } from './src/browser-provider.ts';
import { directives } from './src/csp.ts';

/**
 * Keeps the API mocks out of builds with `PUBLIC_API_MOCK=off` (frontend#57).
 *
 * - `__API_MOCKS__` is replaced at build time. It is `false` in an `off` build, so the
 *   `import('./lib/mocks/browser')` in `src/hooks.client.ts` is dead code and no mock chunk is
 *   emitted. In dev and in tests it is always `true`, and `PUBLIC_API_MOCK` decides.
 * - `mockServiceWorker.js` comes from the installed msw package, so it always matches the msw
 *   version. Dev serves it, and a mock build copies it into the client output with one change
 *   (see `keepRegistered`). An `off` build has no such file.
 *
 * `scripts/check-build.mjs` (`pnpm check:build`) checks an `off` build for leftovers.
 */
function apiMocks(command: 'build' | 'serve', mode: string): Plugin {
	// The same rule as `src/env.ts`: anything but `missing` or `all` is `off`.
	const value = loadEnv(mode, process.cwd(), 'PUBLIC_').PUBLIC_API_MOCK;
	const on = command === 'serve' || value === 'missing' || value === 'all';
	const worker = () =>
		readFileSync(createRequire(import.meta.url).resolve('msw/mockServiceWorker.js'));

	return {
		name: 'open-api-mocks',
		config: () => ({ define: { __API_MOCKS__: JSON.stringify(on) } }),
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				if (!req.url?.split('?')[0].endsWith('/mockServiceWorker.js')) return next();
				res.setHeader('Content-Type', 'text/javascript');
				res.end(worker());
			});
		},
		generateBundle() {
			if (!on || this.environment.name !== 'client') return;
			const source = keepRegistered(worker().toString());
			this.emitFile({ type: 'asset', fileName: 'mockServiceWorker.js', source });
		}
	};
}

/**
 * MSW's worker unregisters itself when the last page closes. Loading a page again closes the old
 * one, so that can land after the new page has started, and the page then has no registration: web
 * push reads as missing and Settings has no Notifications section (frontend#889). The app's own
 * worker never does this, so a mock build takes the call out. Dev keeps it: a mock worker left
 * behind there would still be registered with the mocks off.
 */
function keepRegistered(worker: string): string {
	const call = 'await self.registration.unregister()';
	if (worker.split(call).length !== 2)
		throw new Error(`mockServiceWorker.js no longer has one "${call}". Check keepRegistered().`);
	return worker.replace(call, '');
}

/**
 * The app version Profile shows (`src/lib/ui/app-version.ts`): `version` from package.json and
 * the short commit hash, as `__APP_VERSION__` and `__APP_COMMIT__`. The commit is `APP_COMMIT`
 * when the host sets it (a build without the git folder), otherwise git's `HEAD`, otherwise
 * empty, and Profile then shows the version alone.
 */
function appVersion(): Plugin {
	const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
	let commit = process.env.APP_COMMIT ?? '';
	if (!commit) {
		try {
			commit = execFileSync('git', ['rev-parse', 'HEAD'], {
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'ignore']
			});
		} catch {
			commit = '';
		}
	}
	// Only a hex hash goes into the bundle, cut to the usual 7 characters.
	const short = /^[0-9a-f]{7,40}$/i.test(commit.trim()) ? commit.trim().slice(0, 7) : '';
	return {
		name: 'open-app-version',
		config: () => ({
			define: { __APP_VERSION__: JSON.stringify(version), __APP_COMMIT__: JSON.stringify(short) }
		})
	};
}

/**
 * The most browser pages that run tests at once. Vitest opens up to 12, and each asks for the whole
 * module graph again for each test file. On a busy machine Chromium fell behind on those requests,
 * and a click waited behind them for up to 15 seconds, even with 6 pages (frontend#629). The other
 * half is Vitest's own default for `vitest run`, for a small machine. Watch mode would use half the
 * cores.
 */
const browserPages = Math.min(4, Math.max(availableParallelism() - 1, 1));

const NPM = String.raw`node_modules/(\.pnpm/[^/]+/node_modules/)?`;

/**
 * Code that every page needs, in a few files instead of dozens (frontend#863). Without this, the
 * bundler makes a file for each set of pages that share a module, and many tiny files compress
 * badly: about 20 KB more for a first visit. A group also takes what its modules import, so add only
 * code that the root layout already needs, or that nearly every page does, as `loading-state`. `pnpm check:size` fails when a group pulls in too much.
 */
const sharedCode = [
	{
		// SvelteKit's first file sets the payload before anything reads it (`$app/paths` does as it
		// loads), so that file may import only these two and never a file with other code in it.
		name: 'start',
		priority: 1,
		test: /@sveltejs\/kit\/src\/runtime\/client\/payload\.js|vite\/preload-helper/
	},
	{
		name: 'core',
		test: new RegExp(
			`${NPM}(svelte|devalue|tailwind-merge|tailwind-variants|clsx|svelte-sonner|openapi-fetch)/` +
				'|src/lib/(api/|domain/(?!schemas|zod|csv-rows|estimate|index))'
		)
	},
	{
		name: 'kit',
		test: /@sveltejs\/kit\/src\/(?!runtime\/client\/(client-)?entry)/
	},
	{
		name: 'overlay',
		test: new RegExp(
			`${NPM}(@floating-ui/[a-z]+|tabbable|runed|svelte-toolbelt|style-to-object|inline-style-parser)/` +
				'|bits-ui/dist/(internal|bits/(utilities|dialog|alert-dialog|menu|dropdown-menu|avatar))/'
		)
	},
	{
		name: 'ui',
		test: new RegExp(
			'src/lib/ui/(alert|alert-dialog|avatar|button|card|dialog|dropdown-menu|empty|field|label|late|loading-state|not-found|sheet|sidebar|skeleton|sonner|spinner|theme-toggle|app-shell)/' +
				'|@lucide/svelte/dist/(Icon|default|context)'
		)
	},
	{
		// Not on every page, but a list uses its parts together, and a file for each took 1 KB more
		// on Home, Settings and every other page with such a list.
		name: 'item',
		test: /src\/lib\/ui\/item\//
	},
	{
		// The session and who may read what. The root layout uses it all, and a file for each module
		// took about 1 KB more on every page. These import only each other and `core`: a module that
		// imports a feature's index would bring that whole feature in.
		name: 'account',
		test: /src\/lib\/features\/auth\/(account-state|agreements\.svelte|allauth-call|bootstrap|delete-account|guard|reauth\.svelte|session\.svelte|session-read|sign-out|webauthn)\.ts/
	}
];

export default defineConfig(({ command, mode }) => ({
	environments: {
		client: {
			build: { rolldownOptions: { output: { codeSplitting: { groups: sharedCode } } } }
		}
	},
	plugins: [
		appVersion(),
		apiMocks(command, mode),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// SPA mode (plans/frontend-v1/proposal.md section 5): every route falls back to index.html,
			// and the root layout turns off server rendering.
			adapter: adapter({ fallback: 'index.html' }),

			// Off on purpose: MSW owns the service worker in the mock modes. src/hooks.client.ts
			// registers src/service-worker/index.ts itself, only when PUBLIC_API_MOCK is off.
			serviceWorker: { register: false },

			// Absolute asset URLs in every HTML response. The static fallback page already has them,
			// but `vite preview` renders the shell per route with relative ones (./_app on /, ../_app
			// on /account/login), and the worker caches one shell for all routes. The offline e2e
			// check fails without this.
			paths: { relative: false },

			// The Content Security Policy (src/csp.ts). In hash mode SvelteKit writes it into the
			// static shell as a meta tag, with a hash for its own inline script. A meta policy ignores
			// frame-ancestors, report-uri and sandbox, and App Platform cannot send headers for a
			// static site. See "Hosting on App Platform" in README.md.
			csp: { mode: 'hash', directives }
		})
	],
	server: {
		// Same-origin API in dev, so the session cookie and CSRF work. changeOrigin stays
		// false: Host then matches Origin (localhost:5173), which Django's origin check needs.
		proxy: {
			'/api': { target: 'http://127.0.0.1:8000', changeOrigin: false },
			'/_allauth': { target: 'http://127.0.0.1:8000', changeOrigin: false },
			// The browser goes to /oauth/authorize/ itself (Log in with OPEN).
			'/oauth/': { target: 'http://127.0.0.1:8000', changeOrigin: false }
		}
	},
	test: {
		// Vitest blanks CSS imports by default. Let `?raw` imports through, so tests can read
		// stylesheet source (see src/routes/layout.test.ts).
		css: { include: [/\.css\?raw$/] },
		coverage: {
			provider: 'v8',
			include: ['src/**/*.{ts,svelte}'],
			exclude: ['src/**/*.test.ts', 'src/lib/api/generated/**', 'src/lib/mocks/**'],
			// A summary only, with no threshold (plans/frontend-v1/proposal.md section 9).
			reporter: ['text-summary']
		},
		// Two projects. `*.svelte.test.ts` files render components in a real browser; every
		// other test file runs in node.
		// A future global msw/node setup file goes in the `node` project's `setupFiles`, not the
		// root, because the browser project inherits root settings via `extends: true`.
		projects: [
			{
				extends: true,
				test: {
					name: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					setupFiles: ['./src/test-env.ts'],
					environment: 'node'
				}
			},
			{
				extends: true,
				test: {
					name: 'browser',
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					setupFiles: ['vitest-browser-svelte', './src/test-env.ts'],
					maxWorkers: browserPages,
					// After the node project, not beside it.
					sequence: { groupOrder: 1 },
					browser: {
						enabled: true,
						headless: true,
						provider: browserProvider(),
						instances: [{ browser: 'chromium' }]
					}
				}
			}
		]
	}
}));
