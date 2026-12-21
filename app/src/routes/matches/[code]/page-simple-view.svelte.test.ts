/** The match page's route picks the Simple page while Simple view is on (frontend#760). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { simpleView } from '#lib/features/simple-view/index.js';
import Page from './+page.svelte';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('#lib/features/matches/index.js', async () => {
	const Stub = (await import('./match-stub.test.svelte')).default;
	// Each stand-in says which page it is, so the test can tell them apart.
	const named = (kind: string) => (anchor: unknown, props: { code: string }) =>
		Stub(anchor as never, { ...props, kind });
	return { MatchView: named('Standard'), SimpleMatchView: named('Simple') };
});

const params = { code: 'M-7QK2-H9WD-3NF' };

afterEach(() => {
	simpleView.chosen = false;
});

describe('/matches/[code]', () => {
	it('is the standard page while Simple view is off', async () => {
		await render(Page, { params } as never);
		await expect.element(page.getByText(`Standard page for ${params.code}`)).toBeVisible();
		await expect.element(page.getByText(/Simple page/)).not.toBeInTheDocument();
	});

	it('is the Simple page while Simple view is on', async () => {
		simpleView.chosen = true;
		await render(Page, { params } as never);
		await expect.element(page.getByText(`Simple page for ${params.code}`)).toBeVisible();
	});
});
