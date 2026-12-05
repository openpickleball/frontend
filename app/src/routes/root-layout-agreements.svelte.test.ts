import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { agreements, session } from '#lib/features/auth/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn(), goto: vi.fn() }));
const pageState = vi.hoisted(() => ({ page: { url: new URL('http://localhost/matches') } }));
vi.mock('$app/state', () => pageState);
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchSessionExpiry: vi.fn(() => () => {}),
	watchMfaRequired: vi.fn(() => () => {})
}));
vi.mock('#lib/features/offline/send.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	sendQueued: vi.fn(async () => ({ kind: 'retry', offline: true }))
}));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const children = createRawSnippet(() => ({ render: () => '<p>page body</p>' }));
const props = { children, params: {}, data: {} };

function hold(path: string) {
	pageState.page.url = new URL(`http://localhost${path}`);
	vi.spyOn(agreements, 'load').mockImplementation(async () => {
		agreements.pending = [
			{ field: 'accepted_terms', name: 'Terms of Service', href: 'https://openpb.org/terms/' }
		];
	});
	session.apply({ status: 'signed_in', email: 'a@example.com' });
	agreements.hold();
}

afterEach(() => {
	vi.restoreAllMocks();
	agreements.release();
	session.reset();
});

describe('root layout agreements hold', () => {
	it('shows the agreements page instead of the page while held', async () => {
		hold('/matches');
		const screen = await render(RootLayout, props);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Our Terms of Service changed' }))
			.toBeVisible();
		expect(screen.getByText('page body').elements()).toHaveLength(0);
	});

	it.each(['/settings', '/profile/data', '/account/export'])(
		'still shows %s, which the backend keeps open',
		async (path) => {
			hold(path);
			const screen = await render(RootLayout, props);
			await expect.element(screen.getByText('page body')).toBeVisible();
			expect(screen.getByRole('button', { name: 'Accept and continue' }).elements()).toHaveLength(
				0
			);
		}
	);

	it('lifts the hold on sign out', async () => {
		hold('/matches');
		await render(RootLayout, props);
		session.apply({ status: 'signed_out' });
		await vi.waitFor(() => expect(agreements.held).toBe(false));
	});
});
