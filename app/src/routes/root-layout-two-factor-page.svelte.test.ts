import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, tick } from 'svelte';
import type { SvelteURL } from 'svelte/reactivity';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { page } from '$app/state';
import { reauthPrompt, session } from '#lib/features/auth/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
// The page URL is reactive, so a test can move the player to another page, as a navigation does.
vi.mock('$app/state', async () => {
	const { SvelteURL } = await import('svelte/reactivity');
	return { page: { url: new SvelteURL('http://localhost/') } };
});
// The auth service is not under test. Keep the real store, and stop the layout's own calls.
let mfaRequired: ((enrolled: boolean) => void) | null = null;
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchSessionExpiry: vi.fn(() => () => {}),
	watchMfaRequired: vi.fn((notify: (enrolled: boolean) => void) => {
		mfaRequired = notify;
		return () => {
			mfaRequired = null;
		};
	})
}));

// The queue never reaches a backend here: every send waits for a connection.
vi.mock('#lib/features/offline/send.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	sendQueued: vi.fn(async () => ({ kind: 'retry', offline: true }))
}));

// The notifications list is not under test. Stop the layout's own read from reaching the network.
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const props = { children, params: {}, data: {} };

const SET_UP = 'This needs two-factor authentication.';
const CONFIRM = 'Confirm with a code from your authenticator app.';

/** Move the player to `pathname`, as a navigation would. */
async function goTo(pathname: string) {
	(page.url as SvelteURL).pathname = pathname;
	await tick();
}

/** The titles of the toasts that are showing and not dismissed. */
const shown = () => toast.getActiveToasts().map((item) => item.title);

afterEach(async () => {
	toast.dismiss();
	reauthPrompt.settle(false);
	await goTo('/');
	vi.restoreAllMocks();
	session.reset();
});

describe('root layout mfa_required notice on the two-factor page', () => {
	it('shows no set-up toast on the two-factor page', async () => {
		await goTo('/profile/two-factor');
		await render(RootLayout, props);
		mfaRequired?.(false);
		await tick();
		expect(shown()).toEqual([]);
	});

	it('dismisses a set-up toast that is showing when the player reaches the two-factor page', async () => {
		const screen = await render(RootLayout, props);
		mfaRequired?.(false);
		await expect.element(screen.getByText(SET_UP)).toBeVisible();
		await goTo('/profile/two-factor');
		await vi.waitFor(() => expect(shown()).toEqual([]));
	});

	it('still shows the set-up toast, with its button, on any other page', async () => {
		const screen = await render(RootLayout, props);
		await goTo('/profile');
		mfaRequired?.(false);
		await expect.element(screen.getByText(SET_UP)).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Set up two-factor' })).toBeVisible();
		expect(shown()).toEqual([SET_UP]);
	});

	it('shows the confirm toast on the two-factor page', async () => {
		await goTo('/profile/two-factor');
		const screen = await render(RootLayout, props);
		mfaRequired?.(true);
		await expect.element(screen.getByText(CONFIRM)).toBeVisible();
		await expect.element(screen.getByRole('button', { name: "Confirm it's you" })).toBeVisible();
	});

	it('keeps the confirm toast when the player reaches the two-factor page', async () => {
		const screen = await render(RootLayout, props);
		mfaRequired?.(true);
		await expect.element(screen.getByText(CONFIRM)).toBeVisible();
		await goTo('/profile/two-factor');
		await tick();
		expect(shown()).toEqual([CONFIRM]);
		await expect.element(screen.getByText(CONFIRM)).toBeVisible();
	});
});

describe('root layout mfa_required notice when two-factor was turned off', () => {
	it('closes a confirm toast on the two-factor page once the account has no two-factor', async () => {
		await goTo('/profile/two-factor');
		const screen = await render(RootLayout, props);
		mfaRequired?.(true);
		await expect.element(screen.getByText(CONFIRM)).toBeVisible();
		// A fresh check says two-factor is off, for example turned off on another device.
		mfaRequired?.(false);
		await vi.waitFor(() => expect(shown()).toEqual([]));
	});
});
