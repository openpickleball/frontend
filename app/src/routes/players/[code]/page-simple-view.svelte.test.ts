/** A player's page picks the Simple page while Simple view is on (frontend#762). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

// Each stand-in says which page it is, so the test can tell them apart. The getter keeps the code
// live, as a spread would not.
async function named(kind: string) {
	const Stub = (await import('./page-stub.test.svelte')).default;
	return (anchor: unknown, props: { code: string }) =>
		Stub(anchor as never, {
			kind,
			get code() {
				return props.code;
			}
		});
}
vi.mock('#lib/features/players/index.js', async (actual) => ({
	...(await actual<object>()),
	PlayerProfile: await named('Standard'),
	// Whose page it is, as the route asks: never read in this test.
	pageOwner: () => ({
		held: 'loading',
		preview: false,
		viewAs: undefined,
		viewer: null,
		errorCode: null,
		errorKind: null,
		retry: async () => {},
		query: () => ''
	})
}));
vi.mock('#lib/features/simple-view/index.js', async (actual) => ({
	...(await actual<object>()),
	SimplePlayerView: await named('Simple')
}));

const { default: Page } = await import('./+page.svelte');

const params = { code: 'P-4RWN-8TQ3' };

afterEach(() => {
	simpleView.chosen = false;
});

describe('/players/[code]', () => {
	it('is the standard page while Simple view is off', async () => {
		await render(Page, { params } as never);
		await expect.element(page.getByText(`Standard page for ${params.code}`)).toBeVisible();
		expect(page.getByText(/Simple page/).elements()).toHaveLength(0);
	});

	it('is the Simple page while Simple view is on', async () => {
		simpleView.chosen = true;
		await render(Page, { params } as never);
		await expect.element(page.getByText(`Simple page for ${params.code}`)).toBeVisible();
		expect(page.getByText(/Standard page/).elements()).toHaveLength(0);
	});

	it('keeps the view it opened with, and a fresh mount picks the view', async () => {
		const screen = await render(Page, { params } as never);
		await expect.element(page.getByText(`Standard page for ${params.code}`)).toBeVisible();
		simpleView.chosen = true;
		await new Promise((resolve) => requestAnimationFrame(resolve));
		await expect.element(page.getByText(`Standard page for ${params.code}`)).toBeVisible();
		screen.unmount();
		await render(Page, { params } as never);
		await expect.element(page.getByText(`Simple page for ${params.code}`)).toBeVisible();
	});
});
