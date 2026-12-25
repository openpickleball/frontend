/**
 * Review round 2, B1: the layout mounted the page again after an accept even when the player had
 * typed into it, so what they typed was gone. Typed data keeps the page mounted.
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
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/organizer/new') } }));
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
	render: () => '<label>Organizer name <input id="typed" /></label>',
	setup: () => {
		mounts++;
	}
}));

afterEach(() => {
	agreements.reset();
	session.reset();
});

describe('root layout, typed data and the agreements revision', () => {
	it('keeps the page mounted once the player typed into it', async () => {
		session.apply({ status: 'signed_in', email: 'typed.layout@example.com' });
		await render(RootLayout, { children, params: {}, data: {} });
		const input = document.getElementById('typed') as HTMLInputElement;
		input.value = 'Saltmarsh Open Play';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		const before = mounts;
		agreements.revision++;
		flushSync();
		expect(mounts).toBe(before);
		expect((document.getElementById('typed') as HTMLInputElement).value).toBe(
			'Saltmarsh Open Play'
		);
	});
});
