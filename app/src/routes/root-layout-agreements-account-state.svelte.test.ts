/**
 * Review round 1, F5: after an accept the layout reran the page loads but never read the organizer
 * memberships again, so a list refused during the hold stayed refused.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { agreements, loadAccountState, session } from '#lib/features/auth/index.js';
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
let accepted: (() => void) | null = null;
vi.mock('#lib/features/auth/agreements.svelte.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchAgreementsRequired: vi.fn((onAccepted: () => void) => {
		accepted = onAccepted;
		return () => {
			accepted = null;
		};
	})
}));
vi.mock('#lib/features/offline/send.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	sendQueued: vi.fn(async () => ({ kind: 'retry', offline: true }))
}));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));

afterEach(() => {
	agreements.reset();
	session.reset();
});

describe('root layout after an accept', () => {
	it('reads the organizer memberships again', async () => {
		session.apply({ status: 'signed_in', email: 'organizer.held@example.com' });
		await render(RootLayout, { children, params: {}, data: {} });
		vi.mocked(loadAccountState).mockClear();
		accepted?.();
		expect(loadAccountState).toHaveBeenCalled();
	});
});
