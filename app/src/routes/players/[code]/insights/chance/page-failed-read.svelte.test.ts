/** Check your chance gives the advice that fits why your player's code didn't load (frontend#804, frontend#867). */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

const { default: Page } = await import('./+page.svelte');

const props = {
	params: { code: 'P-AAAA-AAAA' },
	data: { preview: false, format: null, year: null }
};

/** Every call to the backend from now on gets this answer. Returns the reads of your player. */
function answer(with_: () => Promise<Response>): string[] {
	const reads: string[] = [];
	vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
		const url = new URL(input instanceof Request ? input.url : String(input), location.href);
		if (url.pathname.endsWith('/me/player')) reads.push(url.pathname);
		return with_();
	});
	return reads;
}

afterEach(async () => {
	await cleanup();
	vi.unstubAllGlobals();
});

it.each([
	[
		'the backend fails',
		async () => Response.json({ code: 'server_error', message: 'Failed.' }, { status: 500 }),
		'Something went wrong on our side. Wait a moment, then try again.'
	],
	[
		'there is no connection',
		async () => {
			throw new TypeError('Failed to fetch');
		},
		'Check your connection and try again.'
	]
])('when %s, says what to do and asks again on Try again', async (_name, with_, advice) => {
	const reads = answer(with_);
	await render(Page, props as never);
	const alert = page.getByRole('alert');
	await expect.element(alert).toBeVisible();
	await expect
		.element(page.getByRole('heading', { level: 1 }))
		.toHaveTextContent('Check your chance');
	const text = alert.element().textContent;
	expect(text).toContain("We can't load your account.");
	expect(text).toContain(advice);
	if (!advice.includes('connection')) expect(text).not.toContain('connection');

	const before = reads.length;
	await alert.getByRole('button', { name: 'Try again' }).click();
	await expect.poll(() => reads.length).toBeGreaterThan(before);
});
