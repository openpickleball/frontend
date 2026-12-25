/**
 * Review round 1, F6: the layout mounts the page again when the agreements revision moves, so a
 * screen that loads its own data loads it again after an accept.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, flushSync } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { agreements, session } from '#lib/features/auth/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchSessionExpiry: vi.fn(() => () => {}),
	watchMfaRequired: vi.fn(() => () => {}),
	loadAccountState: vi.fn(async () => {})
}));
vi.mock('#lib/features/auth/agreements.svelte.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchAgreementsRequired: vi.fn(() => () => {})
}));
vi.mock('#lib/features/offline/send.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	sendQueued: vi.fn(async () => ({ kind: 'retry', offline: true }))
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

afterEach(() => {
	agreements.reset();
	session.reset();
});

describe('root layout and the agreements revision', () => {
	it('mounts the page again when the revision moves', async () => {
		session.apply({ status: 'signed_in', email: 'revision.layout@example.com' });
		const screen = await render(RootLayout, { children, params: {}, data: {} });
		await expect.element(screen.getByText('page')).toBeVisible();
		const before = mounts;
		agreements.revision++;
		flushSync();
		expect(mounts).toBe(before + 1);
	});
});
