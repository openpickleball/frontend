/**
 * Another account signed in in another tab. The first change here sends nothing, and the layout says
 * who is signed in now and mounts the page again, so nothing typed for the first player stays.
 * Made-up addresses only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { cleanup, render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session, watchAccountBeforeChanges } from '#lib/features/auth/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchAccountBeforeChanges: vi.fn(() => () => {}),
	watchSessionExpiry: vi.fn(() => () => {}),
	watchMfaRequired: vi.fn(() => () => {}),
	loadAccountState: vi.fn(async () => {})
}));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

let mounts = 0;
const children = createRawSnippet(() => ({
	render: () => '<p>page</p>',
	setup: () => {
		mounts++;
	}
}));

afterEach(async () => {
	await cleanup();
	session.reset();
});

it('names the account, reads the page again and mounts it again', async () => {
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	const screen = await render(RootLayout, { children, params: {}, data: {} });
	await expect.element(screen.getByText('page', { exact: true })).toBeVisible();
	const before = mounts;
	expect(watchAccountBeforeChanges).toHaveBeenCalledOnce();

	session.apply({ status: 'signed_in', email: 'wren@example.com' });
	vi.mocked(watchAccountBeforeChanges).mock.calls[0][0]('wren@example.com');

	await expect
		.element(screen.getByText("You're now signed in as wren@example.com"))
		.toBeInTheDocument();
	expect(mounts).toBe(before + 1);
	expect(invalidateAll).toHaveBeenCalled();
});
