/**
 * The root layout and the agreements hold (backend ADR 0082): the notice shows above every page
 * for a signed-in player, the bare account pages too, and an accept runs what the hold blocked
 * again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { agreements, session } from '#lib/features/auth/index.js';
import { needsYou } from '#lib/features/matches/index.js';
import { notifications } from '#lib/features/notifications/index.js';
import { EARLIER_READ } from '#lib/features/same-teams/index.js';
import { offlineQueue } from '#lib/features/offline/index.js';
import { myCode } from '#lib/features/players/index.js';
import RootLayout from './+layout.svelte';

const where = vi.hoisted(() => ({ url: new URL('http://localhost/') }));

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: where }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchSessionExpiry: vi.fn(() => () => {}),
	watchMfaRequired: vi.fn(() => () => {})
}));
// Keep the real store. Catch what the layout runs after an accept.
let accepted: (() => void) | null = null;
let background: readonly string[] = [];
vi.mock('#lib/features/auth/agreements.svelte.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	watchAgreementsRequired: vi.fn(
		(onAccepted: () => void, options: { background: readonly string[] }) => {
			accepted = onAccepted;
			background = options.background;
			return () => {
				accepted = null;
			};
		}
	)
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
const props = { children, params: {}, data: {} };

function hold(): void {
	agreements.status = 'held';
	agreements.pending = ['terms_of_service', 'privacy_policy'];
}

beforeEach(() => {
	where.url = new URL('http://localhost/');
});

afterEach(() => {
	vi.restoreAllMocks();
	agreements.reset();
	session.reset();
});

describe('root layout agreements notice', () => {
	it('shows the notice above the page for a held player', async () => {
		session.apply({ status: 'signed_in', email: 'held@example.com' });
		const screen = await render(RootLayout, props);
		hold();
		await expect.element(screen.getByTestId('agreements-notice')).toBeVisible();
		const notice = screen.getByTestId('agreements-notice').element();
		const pageText = screen.getByText('page').element();
		expect(
			notice.compareDocumentPosition(pageText) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('shows it on the bare account pages too', async () => {
		where.url = new URL('http://localhost/account/sessions');
		session.apply({ status: 'signed_in', email: 'held@example.com' });
		const screen = await render(RootLayout, props);
		hold();
		await expect.element(screen.getByTestId('agreements-notice')).toBeVisible();
	});

	it('shows nothing when nobody is signed in', async () => {
		const screen = await render(RootLayout, props);
		hold();
		await expect.element(screen.getByText('page')).toBeVisible();
		expect(document.querySelector('[data-testid="agreements-notice"]')).toBeNull();
	});

	it('runs what the hold blocked again after an accept', async () => {
		session.apply({ status: 'signed_in', email: 'held@example.com' });
		myCode.status = 'error';
		const loadCode = vi.spyOn(myCode, 'load').mockResolvedValue();
		const loadNeedsYou = vi.spyOn(needsYou, 'load').mockResolvedValue();
		const loadNotifications = vi.spyOn(notifications, 'load').mockResolvedValue();
		const flush = vi.spyOn(offlineQueue, 'flush').mockResolvedValue();
		await render(RootLayout, props);
		loadNotifications.mockClear();
		accepted?.();
		expect(vi.mocked(invalidateAll)).toHaveBeenCalled();
		expect(loadCode).toHaveBeenCalled();
		expect(loadNeedsYou).toHaveBeenCalled();
		expect(loadNotifications).toHaveBeenCalled();
		expect(flush).toHaveBeenCalled();
	});

	it('counts its own reads of the memberships and the clubs as background reads', async () => {
		session.apply({ status: 'signed_in', email: 'held@example.com' });
		await render(RootLayout, props);
		expect(background).toEqual(
			expect.arrayContaining(['/api/v1/organizer/organizers', '/api/v1/clubs'])
		);
	});

	it("counts the read of one day's matches, which the queue makes, as a background read", async () => {
		session.apply({ status: 'signed_in', email: 'held@example.com' });
		await render(RootLayout, props);
		expect(background).toContain(EARLIER_READ);
	});

	it('forgets the hold when the account changes', async () => {
		session.apply({ status: 'signed_in', email: 'held@example.com' });
		await render(RootLayout, props);
		hold();
		const reset = vi.spyOn(agreements, 'reset');
		session.apply({ status: 'signed_out' });
		await vi.waitFor(() => expect(reset).toHaveBeenCalled());
		expect(agreements.status).toBe('clear');
	});
});
