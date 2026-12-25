/** /matches reads your code itself, so a failed read or a missing player never leaves it loading (frontend#965). */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));

const { default: Page } = await import('./+page.svelte');

const props = { data: { page: 1, states: [], format: null } };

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

const failed = async () =>
	Response.json({ code: 'server_error', message: 'Failed.' }, { status: 500 });
const noPlayer = async () =>
	Response.json({ code: 'not_found', message: 'None.', errors: [] }, { status: 404 });
const loading = () => page.getByText('Opening your matches…');

beforeEach(() => session.apply({ status: 'signed_in', email: 'odile@example.com' }));

afterEach(async () => {
	await cleanup();
	vi.unstubAllGlobals();
	myCode.reset();
	session.reset();
});

it.each([
	['the backend fails', failed, 'Wait a moment, then try again.'],
	[
		'there is no connection',
		async () => {
			throw new TypeError('Failed to fetch');
		},
		'Check your connection'
	]
])('when %s, says so and asks again on Try again', async (_name, with_, advice) => {
	const reads = answer(with_);
	await render(Page, props as never);
	const alert = page.getByRole('alert');
	await expect.element(alert).toBeVisible();
	await expect.element(alert).toMatchTextContent(advice);
	await expect.element(loading()).not.toBeInTheDocument();
	expect(reads).toHaveLength(1);

	await alert.getByRole('button', { name: 'Try again' }).click();
	await expect.poll(() => reads.length).toBe(2);
	await expect.element(alert).toBeVisible();
});

it('asks an account with no player for the details', async () => {
	const reads = answer(noPlayer);
	await render(Page, props as never);
	await expect
		.element(page.getByRole('heading', { name: 'Finish your player profile' }))
		.toBeVisible();
	await expect.element(loading()).not.toBeInTheDocument();
	expect(reads).toHaveLength(1);
});

it('reads nothing while a sign out is pending, and reads once the player stays', async () => {
	const reads = answer(failed);
	session.beginSignOut();
	await render(Page, props as never);
	await expect.element(loading()).toBeInTheDocument();
	await new Promise((resolve) => setTimeout(resolve, 50));
	expect(reads).toEqual([]);

	session.endSignOut();
	await expect.poll(() => reads.length).toBe(1);
});
