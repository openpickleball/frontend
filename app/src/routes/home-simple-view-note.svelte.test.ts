/**
 * The standard Home starts with the note that offers Simple view (frontend#764); a player's page,
 * your own preview included, never has it. PlayerProfile is a stand-in that renders as if its
 * profile were ready; `player-profile-lead.svelte.test.ts` covers the loading and error states.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

// The note's choice is read when its module loads, and other files' tests may have turned Simple
// view on in this browser, which stores it. Clear it before anything imports the store.
vi.hoisted(() => localStorage.removeItem('simple-view-note'));

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: true,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), snapshot: vi.fn() }));
vi.mock('#lib/features/players/index.js', async (actual) => ({
	...(await actual<object>()),
	PlayerProfile: (await import('./profile-lead-stub.test.svelte')).default,
	// Whose page it is, as the player route asks: your own code, so this is the preview.
	pageOwner: () => ({
		held: 'ready',
		preview: true,
		viewAs: 'signed_in',
		viewer: CODE,
		errorCode: null,
		errorKind: null,
		retry: async () => {},
		query: () => '?preview=1'
	})
}));

const CODE = 'P-4RWN-8TQ3' as PlayerCode;
const { default: Home } = await import('./+page.svelte');
const { default: PlayerPage } = await import('./players/[code]/+page.svelte');

const note = () => page.getByTestId('simple-view-note');

function ready() {
	myCode.code = CODE;
	myCode.displayName = 'Tamsin Vale';
	myCode.status = 'ready';
}

afterEach(async () => {
	await cleanup();
	simpleView.noteDismissed = false;
	localStorage.removeItem('simple-view-note');
	myCode.reset();
});

describe('the Simple view note on Home', () => {
	it('starts the standard Home, above the profile', async () => {
		ready();
		await render(Home);
		const title = page.getByRole('heading', { level: 1, name: `Profile for ${CODE}` });
		await expect.element(title).toBeVisible();
		await expect.element(note()).toBeVisible();
		expect(
			note().element().compareDocumentPosition(title.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('does not show on Home once dismissed', async () => {
		ready();
		simpleView.noteDismissed = true;
		await render(Home);
		await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible();
		expect(note().elements()).toHaveLength(0);
	});

	it('does not show while Home waits for the player code', async () => {
		myCode.status = 'loading';
		await render(Home);
		await expect.element(page.getByText('Loading your profile…')).toBeInTheDocument();
		expect(note().elements()).toHaveLength(0);
	});

	it('never shows on a player page, your own preview included', async () => {
		ready();
		await render(PlayerPage, { params: { code: CODE } } as never);
		await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible();
		expect(note().elements()).toHaveLength(0);
	});
});
