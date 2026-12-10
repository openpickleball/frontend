import { describe, expect, it } from 'vitest';
import { DEFAULT_STATUS_URL, variables } from './env';

/** Run `PUBLIC_STATUS_URL`'s schema on a raw value, as SvelteKit does at build time. */
async function statusUrl(value: string | undefined): Promise<unknown> {
	const result = await variables.PUBLIC_STATUS_URL.schema['~standard'].validate(value);
	if ('issues' in result && result.issues) throw new Error('the schema rejected the value');
	return result.value;
}

describe('PUBLIC_STATUS_URL', () => {
	it('defaults to the public status page', () => {
		expect(DEFAULT_STATUS_URL).toBe('https://status.openpb.org/');
	});

	it('keeps an https address', async () => {
		expect(await statusUrl('https://example.org/status/')).toBe('https://example.org/status/');
	});

	it('keeps an http localhost address', async () => {
		expect(await statusUrl('http://localhost:3001/')).toBe('http://localhost:3001/');
	});

	it('trims the spaces around an address', async () => {
		expect(await statusUrl('  https://example.org/status/ ')).toBe('https://example.org/status/');
	});

	it.each([
		['https:example.org', 'https://example.org/'],
		['https:/example.org', 'https://example.org/'],
		['HTTPS://Example.org', 'https://example.org/']
	])(
		'gives %j as the absolute address %j, not text the browser reads as relative',
		async (value, href) => {
			expect(await statusUrl(value)).toBe(href);
		}
	);

	it.each([undefined, '', '   ', 'not a url', 'javascript:alert(1)', 'ftp://example.org/'])(
		'falls back to the default for %j',
		async (value) => {
			expect(await statusUrl(value)).toBe(DEFAULT_STATUS_URL);
		}
	);
});
