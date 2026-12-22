/**
 * Use the standard view on a Simple player page must not mount the standard profile while the
 * app goes to Settings (frontend#762, as Home does for frontend#759): its reads would start and
 * be thrown away. The navigation here never ends, so the page stays as it does mid-navigation.
 * Review round 1, finding E. A made-up player.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { goto } from '$app/navigation';
import { listPlayerMatches } from '#lib/features/matches/index.js';
import { fetchPlayerStats } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(() => new Promise(() => {})) }));
vi.mock('#lib/features/matches/index.js', async (actual) => ({
	...(await actual<object>()),
	listPlayerMatches: vi.fn(async () => ({ items: [], count: 0 }))
}));
vi.mock('#lib/features/players/index.js', async (actual) => {
	const Stub = (await import('./page-stub.test.svelte')).default;
	return {
		...(await actual<object>()),
		// The standard profile says when it mounts, and reads nothing itself.
		PlayerProfile: (anchor: unknown, props: { code: string }) =>
			Stub(anchor as never, { code: props.code, kind: 'Standard' }),
		fetchPlayerStats: vi.fn(async () => null),
		fetchPlayerProfile: vi.fn(async () => ({
			code: 'P-4RWN-8TQ3',
			displayName: 'Tamsin Vale',
			city: null,
			region: null,
			genderDivision: null,
			age: null,
			picture: null
		})),
		fetchRatings: vi.fn(async () => ({ demonstration: true, ratings: [] })),
		pageOwner: () => ({
			held: 'ready',
			preview: false,
			viewAs: undefined,
			viewer: 'P-9HJD-3XKB',
			errorCode: null,
			errorKind: null,
			retry: async () => {},
			query: () => ''
		})
	};
});

const { default: Page } = await import('./+page.svelte');

afterEach(() => {
	simpleView.chosen = false;
	simpleView.offNote = false;
	localStorage.removeItem('simple-view');
});

describe('Use the standard view on a Simple player page', () => {
	it('keeps the Simple page until the app has left it, and reads nothing standard', async () => {
		simpleView.chosen = true;
		await render(Page, { params: { code: 'P-4RWN-8TQ3' } } as never);
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' }))
			.toBeVisible();
		await page.getByRole('button', { name: 'Use the standard view', exact: true }).click();
		expect(goto).toHaveBeenCalledExactlyOnceWith('/settings');
		await new Promise((resolve) => requestAnimationFrame(resolve));
		expect(page.getByText(/Standard page/).elements()).toHaveLength(0);
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' }))
			.toBeVisible();
		expect(fetchPlayerStats).not.toHaveBeenCalled();
		expect(listPlayerMatches).not.toHaveBeenCalled();
	});
});
