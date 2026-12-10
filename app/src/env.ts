import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * Environment variables (SvelteKit 3: declared here, read from `$app/env/public`).
 *
 * `PUBLIC_API_MOCK` is `off` (default), `missing` or `all`. It is static: the value is
 * fixed when the app is built or the dev server starts. The check below repeats
 * `parseMockMode` in `lib/mocks/mode.ts` on purpose, so this file imports nothing from
 * `lib/`. Anything else counts as `off`, so a typo never turns mocks on.
 *
 * An `off` build ships no mock code and no `mockServiceWorker.js` (see `vite.config.ts`, and
 * `pnpm check:build`, which checks it).
 *
 * `PUBLIC_STATUS_URL` is the address of OPEN's public status page, linked from Settings. It is
 * static too. Unset, or anything but an absolute `http:` or `https:` address, it is
 * `DEFAULT_STATUS_URL`, so a typo or a `javascript:` value never reaches the link. The link gets
 * the parsed address, not the raw text, so `https:example.org` becomes `https://example.org/`
 * instead of a path the browser resolves inside the app.
 */
export const DEFAULT_STATUS_URL = 'https://status.openpb.org/';

/** `value` parsed to its full `http:` or `https:` address, otherwise the default. */
function statusUrl(value: string | undefined): string {
	const trimmed = value?.trim() ?? '';
	if (!URL.canParse(trimmed)) return DEFAULT_STATUS_URL;
	const url = new URL(trimmed);
	return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : DEFAULT_STATUS_URL;
}

export const variables = defineEnvVars({
	PUBLIC_API_MOCK: {
		public: true,
		static: true,
		description: 'Which API requests the mocks answer: off, missing or all.',
		schema: (value) => (value === 'missing' || value === 'all' ? value : ('off' as const))
	},
	PUBLIC_STATUS_URL: {
		public: true,
		static: true,
		description: "The address of OPEN's public status page, linked from Settings.",
		schema: statusUrl
	}
});
