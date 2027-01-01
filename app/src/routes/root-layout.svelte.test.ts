import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import {
	endDeletedAccount,
	reauthPrompt,
	requestReauth,
	session,
	unsentMatches
} from '#lib/features/auth/index.js';
import { matchCache } from '#lib/features/matches/index.js';
import { createOfflineQueue, offlineQueue } from '#lib/features/offline/index.js';
import { myCode } from '#lib/features/players/index.js';
import type { PlayerCode } from '#lib/domain/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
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
	sendQueued: vi.fn(async () => ({ kind: 'retry' }))
}));

// The notifications list is not under test. Stop the layout's own read from reaching the network.
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const props = { children, params: {}, data: {} };

let resetCode: ReturnType<typeof vi.spyOn>;
let resetCache: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
	resetCode = vi.spyOn(myCode, 'reset');
	resetCache = vi.spyOn(matchCache, 'reset');
});

afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

describe('root layout account switch', () => {
	it('does not clear anything for the first read of the session', async () => {
		await render(RootLayout, props);
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await vi.waitFor(() => expect(session.isSignedIn).toBe(true));
		await Promise.resolve();
		expect(resetCode).not.toHaveBeenCalled();
		expect(resetCache).not.toHaveBeenCalled();
	});

	it('clears the code and the match cache on sign out', async () => {
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await render(RootLayout, props);
		session.apply({ status: 'signed_out' });

		await vi.waitFor(() => expect(resetCode).toHaveBeenCalledOnce());
		expect(resetCache).toHaveBeenCalledOnce();
	});

	it('clears them when another account signs in on the same device', async () => {
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await render(RootLayout, props);
		session.apply({ status: 'signed_in', email: 'b@example.com' });

		await vi.waitFor(() => expect(resetCode).toHaveBeenCalledOnce());
		expect(resetCache).toHaveBeenCalledOnce();
	});

	it('leaves them alone when the same account is applied again', async () => {
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await render(RootLayout, props);
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await Promise.resolve();
		expect(resetCode).not.toHaveBeenCalled();
		expect(resetCache).not.toHaveBeenCalled();
	});
});

describe('root layout offline queue', () => {
	it('tells the queue at once that its account is not the one signed in any more', async () => {
		const setCheck = vi.spyOn(offlineQueue, 'setAccountCheck');
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await render(RootLayout, props);
		const stillHere = setCheck.mock.calls[0][0];
		expect(stillHere('a@example.com')).toBe(true);
		// Before the layout's effect has given the queue the new account (frontend#1060).
		session.apply({ status: 'signed_in', email: 'b@example.com' });
		expect(stillHere('a@example.com')).toBe(false);
		session.apply({ status: 'signed_out' });
		expect(stillHere('b@example.com')).toBe(false);
	});
});

describe('root layout bell data', () => {
	it('reads the code, read only, on any page once signed in, so the bell can count', async () => {
		myCode.reset();
		const peek = vi.spyOn(myCode, 'peek').mockResolvedValue();
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await render(RootLayout, props);
		await vi.waitFor(() => expect(peek).toHaveBeenCalledOnce());
	});

	it('reads nothing for a visitor who is signed out', async () => {
		myCode.reset();
		const peek = vi.spyOn(myCode, 'peek').mockResolvedValue();
		session.apply({ status: 'signed_out' });
		await render(RootLayout, props);
		await Promise.resolve();
		expect(peek).not.toHaveBeenCalled();
	});
});

describe('root layout account picture', () => {
	// A made-up player. The URLs are not API routes, so nothing goes to the dev proxy.
	const CODE = 'P-4RWN-8TQ3' as PlayerCode;
	const picture = { small: '/made-up/tamsin-128.png', large: '/made-up/tamsin-512.png' };
	const images = () =>
		[...document.querySelectorAll('[data-account-trigger] img')].map((image) =>
			image.getAttribute('src')
		);

	afterEach(() => myCode.reset());

	it('gives the account button and the Account tab the small picture, and follows a change', async () => {
		vi.spyOn(myCode, 'peek').mockResolvedValue();
		myCode.reset();
		myCode.code = CODE;
		myCode.displayName = 'Tamsin Vale';
		myCode.picture = picture;
		myCode.status = 'ready';
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		await render(RootLayout, props);
		// The side nav's account button and the tab bar's Account tab.
		await vi.waitFor(() => expect(images()).toEqual([picture.small, picture.small]));
		myCode.showPicture(CODE, null);
		await vi.waitFor(() => expect(images()).toEqual([]));
	});
});

describe('root layout reauthentication prompt', () => {
	it('opens the one prompt when a call asks for a reauthentication', async () => {
		const screen = await render(RootLayout, props);
		const asked = requestReauth(['password']);
		await expect.element(screen.getByRole('dialog')).toBeVisible();
		await screen.getByRole('button', { name: 'Cancel' }).click();
		expect(await asked).toBe(false);
	});
});

describe('root layout mfa_required notice', () => {
	afterEach(() => {
		toast.dismiss();
		reauthPrompt.settle(false);
	});

	it('explains it and links to the two-factor setup, once however often it comes', async () => {
		const screen = await render(RootLayout, props);
		mfaRequired?.(false);
		mfaRequired?.(false);
		await expect.element(screen.getByText('This needs two-factor authentication.')).toBeVisible();
		expect(document.querySelectorAll('[data-sonner-toast]')).toHaveLength(1);
		await screen.getByRole('button', { name: 'Set up two-factor' }).click();
		expect(vi.mocked(goto)).toHaveBeenCalledWith('/profile/two-factor');
	});

	it('offers the code prompt to an account that has two-factor', async () => {
		const screen = await render(RootLayout, props);
		mfaRequired?.(true);
		await expect
			.element(screen.getByText('Confirm with a code from your authenticator app.'))
			.toBeVisible();
		await screen.getByRole('button', { name: "Confirm it's you" }).click();
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['code']));
	});

	it('says nothing of a passkey where the browser has none (review C13)', async () => {
		vi.stubGlobal('PublicKeyCredential', undefined);
		try {
			session.passkeys = 1;
			session.totp = true;
			const screen = await render(RootLayout, props);
			mfaRequired?.(true);
			await expect
				.element(screen.getByText('Confirm with a code from your authenticator app.'))
				.toBeVisible();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('offers the passkey too to an account that has one (frontend#440)', async () => {
		session.passkeys = 1;
		const screen = await render(RootLayout, props);
		mfaRequired?.(true);
		await expect.element(screen.getByText('Confirm with your passkey or a code.')).toBeVisible();
		await screen.getByRole('button', { name: "Confirm it's you" }).click();
		await vi.waitFor(() => expect(reauthPrompt.request?.methods).toEqual(['passkey', 'code']));
	});
});

describe('root layout Organize entry', () => {
	const organize = () => document.querySelectorAll('a[href="/organizer"]');

	it('shows in both navs only once the memberships say member, and goes after', async () => {
		session.apply({ status: 'signed_in', email: 'organizer@example.com' });
		await render(RootLayout, props);
		// Unknown while the memberships load: no entry.
		expect(organize()).toHaveLength(0);
		session.organizers = [
			{
				organizer: 'G-K7MQ-2RD4',
				name: 'Larkspur Paddle League',
				role: 'admin',
				verified: true,
				verification_requested: false,
				in_trial: false,
				trial: null
			}
		];
		// The side nav and the tab bar each have the entry.
		await vi.waitFor(() => expect(organize()).toHaveLength(2));
		session.organizers = [];
		await vi.waitFor(() => expect(organize()).toHaveLength(0));
	});

	it('shows for a club admin who is no organizer member', async () => {
		session.apply({ status: 'signed_in', email: 'warden@example.com' });
		await render(RootLayout, props);
		session.organizers = [];
		session.clubs = [];
		expect(organize()).toHaveLength(0);
		session.clubs = [{ club: 'C-TEST-0001', name: 'Osier Lane Club', city: '', region: '' }];
		await vi.waitFor(() => expect(organize()).toHaveLength(2));
		session.clubs = [];
		await vi.waitFor(() => expect(organize()).toHaveLength(0));
	});
});

describe('root layout account deletion', () => {
	// A made-up account, and a match it recorded on this device that was not sent.
	const EMAIL = 'quill@example.com';
	const match = {
		own: 'P-AAAA-BBBB',
		body: {
			format: 'singles' as const,
			played_on: '2026-11-14',
			team_a: ['P-AAAA-BBBB'],
			team_b: ['P-CCCC-DDDD'],
			games: [{ team_a: 11, team_b: 6 }]
		},
		form: { format: 'singles' }
	};
	/** A second queue on the same device storage, as a reload of the app would read it. */
	const readAgain = async () => {
		const queue = createOfflineQueue({ send: async () => ({ kind: 'retry' }) });
		await queue.setAccount(EMAIL);
		return queue;
	};

	afterEach(async () => {
		await offlineQueue.setAccount(null);
		await (await readAgain()).forget();
	});

	it("deletes the account's unsent matches from the device, after telling the dialog the count", async () => {
		session.apply({ status: 'signed_in', email: EMAIL });
		await render(RootLayout, props);
		await vi.waitFor(() => offlineQueue.add(match));
		expect(offlineQueue.unsent).toBe(1);
		expect(unsentMatches()).toBe(1);

		endDeletedAccount();

		expect(session.isSignedIn).toBe(false);
		expect(session.accountDeleted).toBe('deleted');
		expect(offlineQueue.unsent).toBe(0);
		expect(unsentMatches()).toBe(0);
		await vi.waitFor(async () => expect((await readAgain()).unsent).toBe(0));
	});

	it('removes the kept record form on a sign out', async () => {
		session.apply({ status: 'signed_in', email: EMAIL });
		await render(RootLayout, props);
		sessionStorage.setItem('open:v1:record-draft:P-AAAA-BBBB', '{}');
		endDeletedAccount();
		expect(sessionStorage.getItem('open:v1:record-draft:P-AAAA-BBBB')).toBeNull();
	});
});
