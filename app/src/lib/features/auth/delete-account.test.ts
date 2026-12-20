/**
 * Deleting the account (plan `delete-account`, criteria 4 to 6). The service against the mocks and
 * how the device ends the account once the backend answers 204, then each way the answer can go
 * wrong or unclear, and when the memory of an unclear try ends or stays.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reauthFlowsOf, createApi, type Api } from '#lib/api/index.js';
import {
	MFA_REQUIRED_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	STAFF_EMAIL,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { reauthenticationRequiredOpen, throttled } from '#lib/mocks/responses.js';
import { DELETE_ACCOUNT_ATTEMPTS, mockStore } from '#lib/mocks/store.js';
import { reauthPrompt, withReauth } from './reauth.svelte';
import { session } from './session.svelte';
import {
	authenticateMfa,
	deleteAccount,
	endDeletedAccount,
	login,
	logout,
	onSignOut,
	reauthenticate,
	reauthenticateMfa,
	resetBootstrap,
	setUnsentMatchesSource,
	signup,
	unsentMatches,
	watchSessionExpiry
} from './services';
import {
	ME,
	SESSION,
	expectPlainExpiry as expectPlainExpiryOf,
	failure,
	proxyPage
} from './testing/delete-account';

useMockApi();

/**
 * A fresh device signed in as the verified player and reauthenticated, with a sign-out listener
 * (`heard`, emptied once the sign-in is done) and the session watcher. Call `stop` after the test.
 */
export async function openSignedInDevice(onExpired: () => void = () => {}) {
	const api = cookieJarApi();
	resetBootstrap();
	session.reset();
	const heard: (string | null)[] = [];
	const stops = [onSignOut((email) => heard.push(email)), watchSessionExpiry(onExpired, { api })];
	await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
	await reauthenticate(MOCK_PASSWORD, { api });
	heard.length = 0;
	return {
		api,
		heard,
		stop: () => {
			for (const stop of stops) stop();
		}
	};
}

describe('the service against the mocks', () => {
	let api: ReturnType<typeof cookieJarApi>;

	beforeEach(() => {
		api = cookieJarApi();
		resetBootstrap();
		session.reset();
	});

	afterEach(() => {
		reauthPrompt.settle(false);
		session.reset();
	});

	const signIn = (email: string) => login({ email, password: MOCK_PASSWORD }, { api });

	describe('deleteAccount', () => {
		it('deletes the account after a reauthentication and ends it on this device', async () => {
			await signIn(VERIFIED_EMAIL);
			await reauthenticate(MOCK_PASSWORD, { api });
			await deleteAccount({ api });
			expect(mockStore.accountByEmail(VERIFIED_EMAIL)).toBeUndefined();
			expect(session.status).toBe('signed_out');
			expect(session.accountDeleted).toBe('deleted');
			expect(session.expired).toBe(false);
		});

		it('asks for a reauthentication first, and leaves the account signed in', async () => {
			await signIn(VERIFIED_EMAIL);
			const error = await failure(deleteAccount({ api }));
			expect(error.status).toBe(403);
			expect(error.code).toBe('reauthentication_required');
			expect(reauthFlowsOf(error)).toEqual(['password', 'code']);
			expect(session.isSignedIn).toBe(true);
			expect(session.accountDeleted).toBeNull();
		});

		it('sends the delete again through withReauth once the player confirms', async () => {
			await signIn(VERIFIED_EMAIL);
			const done = withReauth(() => deleteAccount({ api }));
			await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
			await reauthenticate(MOCK_PASSWORD, { api });
			reauthPrompt.settle(true);
			await done;
			expect(mockStore.accountByEmail(VERIFIED_EMAIL)).toBeUndefined();
			expect(session.accountDeleted).toBe('deleted');
		});

		it('is refused with mfa_required for an account that must set up two-factor', async () => {
			await signIn(MFA_REQUIRED_EMAIL);
			const error = await failure(deleteAccount({ api }));
			expect(error.status).toBe(403);
			expect(error.code).toBe('mfa_required');
			expect(session.isSignedIn).toBe(true);
		});

		it('is refused with a 409 conflict for a staff account', async () => {
			await signIn(STAFF_EMAIL);
			await authenticateMfa(MOCK_TOTP_CODE, { api });
			await reauthenticateMfa(MOCK_TOTP_CODE, { api });
			const error = await failure(deleteAccount({ api }));
			expect(error.status).toBe(409);
			expect(error.code).toBe('conflict');
			expect(mockStore.accountByEmail(STAFF_EMAIL)).toBeDefined();
			expect(session.isSignedIn).toBe(true);
			expect(session.accountDeleted).toBeNull();
		});

		it('is throttled past the attempt limit', async () => {
			await signIn(VERIFIED_EMAIL);
			for (let i = 0; i < DELETE_ACCOUNT_ATTEMPTS; i += 1) await failure(deleteAccount({ api }));
			await reauthenticate(MOCK_PASSWORD, { api });
			const error = await failure(deleteAccount({ api }));
			expect(error.kind).toBe('throttled');
			expect(session.isSignedIn).toBe(true);
		});

		it('has ended the account before any code that waits on it runs', async () => {
			await signIn(VERIFIED_EMAIL);
			await reauthenticate(MOCK_PASSWORD, { api });
			const deleting = deleteAccount({ api });
			let seen: { signedIn: boolean; deleted: string | null } | null = null;
			// Registered before the caller's own await, so it runs first: as another 401 callback would.
			void deleting.then(() => {
				seen = { signedIn: session.isSignedIn, deleted: session.accountDeleted };
			});
			await deleting;
			expect(seen).toEqual({ signedIn: false, deleted: 'deleted' });
		});

		it('does not mark the session expired on a later 401', async () => {
			await signIn(VERIFIED_EMAIL);
			await reauthenticate(MOCK_PASSWORD, { api });
			const onExpired = vi.fn();
			const stop = watchSessionExpiry(onExpired, { api });
			await deleteAccount({ api });
			const later = await api.open.GET('/api/v1/accounts/me');
			stop();
			expect(later.response.status).toBe(401);
			expect(session.expired).toBe(false);
			expect(session.accountDeleted).toBe('deleted');
			expect(onExpired).not.toHaveBeenCalled();
		});
	});

	describe('endDeletedAccount', () => {
		it('runs the sign-out listeners with the email while still signed in, then signs out', () => {
			session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
			const heard: [string | null, boolean][] = [];
			const stop = onSignOut((email) => heard.push([email, session.isSignedIn]));
			endDeletedAccount();
			stop();
			expect(heard).toEqual([[VERIFIED_EMAIL, true]]);
			expect(session.status).toBe('signed_out');
			expect(session.email).toBeNull();
			expect(session.accountDeleted).toBe('deleted');
			expect(session.expired).toBe(false);
		});

		it('still ends the account when a listener throws', () => {
			session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
			const stop = onSignOut(() => {
				throw new Error('storage is blocked');
			});
			endDeletedAccount();
			stop();
			expect(session.status).toBe('signed_out');
			expect(session.accountDeleted).toBe('deleted');
		});

		it('leaves sign out as it was: listeners run and nothing says the account was deleted', async () => {
			await signIn(VERIFIED_EMAIL);
			let calls = 0;
			const stop = onSignOut(() => calls++);
			await logout({ api });
			stop();
			expect(calls).toBe(1);
			expect(session.accountDeleted).toBeNull();
		});
	});

	describe('session.accountDeleted', () => {
		it('is cleared by the next apply, such as a sign-in', () => {
			session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
			session.markDeleted();
			expect(session.accountDeleted).toBe('deleted');
			session.apply({ status: 'signed_in', email: 'another@example.com' });
			expect(session.accountDeleted).toBeNull();
		});

		it('is cleared by reset', () => {
			session.markDeleted();
			session.reset();
			expect(session.accountDeleted).toBeNull();
		});

		it('is not set by an expiry', () => {
			session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
			session.expire(session.mark());
			expect(session.expired).toBe(true);
			expect(session.accountDeleted).toBeNull();
		});
	});

	describe('unsentMatches', () => {
		it('is 0 when no source is set', () => {
			expect(unsentMatches()).toBe(0);
		});

		it('returns the source count, and 0 again once the source is removed', () => {
			const stop = setUnsentMatchesSource(() => 3);
			expect(unsentMatches()).toBe(3);
			stop();
			expect(unsentMatches()).toBe(0);
		});

		it('is 0 when the source throws', () => {
			const stop = setUnsentMatchesSource(() => {
				throw new Error('storage is blocked');
			});
			expect(unsentMatches()).toBe(0);
			stop();
		});

		it('keeps a newer source when an older one is removed', () => {
			const stopOld = setUnsentMatchesSource(() => 1);
			const stopNew = setUnsentMatchesSource(() => 2);
			stopOld();
			expect(unsentMatches()).toBe(2);
			stopNew();
		});
	});
});

describe('when another request gets its 401 first', () => {
	/**
	 * The real client against the mocks, with a cookie jar. `beforeDeleteAnswer` runs after the
	 * backend answered the DELETE and before the client hands that answer on.
	 */
	function racingApi(beforeDeleteAnswer: () => Promise<void>): Api {
		const jar = new Map<string, string>();
		const fetchWithJar: typeof fetch = async (input, init) => {
			const response = await fetch(input, init);
			for (const line of response.headers.getSetCookie()) {
				const [pair] = line.split(';');
				const [name, ...value] = pair.split('=');
				jar.set(name.trim(), value.join('='));
			}
			const method = input instanceof Request ? input.method : (init?.method ?? 'GET');
			const url = input instanceof Request ? input.url : String(input);
			if (method === 'DELETE' && url.endsWith('/api/v1/accounts/me')) await beforeDeleteAnswer();
			return response;
		};
		const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
		return createApi({ baseUrl: 'http://localhost', fetch: fetchWithJar, getCookies });
	}

	beforeEach(() => {
		resetBootstrap();
		session.reset();
	});

	afterEach(() => {
		session.reset();
	});

	it('gives the cleanup the deleted account email when a 401 expired the session first', async () => {
		let expiredFirst = false;
		const api: Api = racingApi(async () => {
			const raced = await api.open.GET('/api/v1/accounts/me');
			expect(raced.response.status).toBe(401);
			expiredFirst = session.expired;
		});
		const stopWatching = watchSessionExpiry(() => {}, { api });
		await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
		await reauthenticate(MOCK_PASSWORD, { api });

		const heard: (string | null)[] = [];
		const stopListening = onSignOut((email) => heard.push(email));
		await deleteAccount({ api });
		stopListening();
		stopWatching();

		expect(expiredFirst).toBe(true);
		expect(heard).toEqual([VERIFIED_EMAIL]);
		expect(session.isSignedIn).toBe(false);
		expect(session.accountDeleted).toBeTruthy();
		expect(session.expired).toBe(false);
	});
});

describe('when the answer is lost', () => {
	let api: ReturnType<typeof cookieJarApi>;
	let heard: (string | null)[];
	let stopDevice: () => void;

	beforeEach(async () => {
		({ api, heard, stop: stopDevice } = await openSignedInDevice());
	});

	afterEach(() => {
		stopDevice();
		session.reset();
	});

	describe('deleteAccount when the answer is lost', () => {
		it('says deleted on a 204', async () => {
			await expect(deleteAccount({ api })).resolves.toBe('deleted');
			expect(session.accountDeleted).toBe('deleted');
		});

		it('ends the account as maybe deleted when the session check says signed out', async () => {
			// The backend deleted the account and ended its sessions, then the connection dropped.
			server.use(
				http.delete(ME, () => {
					mockStore.deleteAccount(VERIFIED_EMAIL);
					return HttpResponse.error();
				})
			);
			await expect(deleteAccount({ api })).resolves.toBe('maybe');
			expect(heard).toEqual([VERIFIED_EMAIL]);
			expect(session.isSignedIn).toBe(false);
			expect(session.accountDeleted).toBe('maybe');
			expect(session.expired).toBe(false);
		});

		it('throws the network error when the session check says still signed in', async () => {
			server.use(http.delete(ME, () => HttpResponse.error()));
			const error = await failure(deleteAccount({ api }));
			expect(error.kind).toBe('network');
			expect(heard).toEqual([]);
			expect(session.isSignedIn).toBe(true);
			expect(session.accountDeleted).toBeNull();
		});

		it('throws the original network error when the session check fails too', async () => {
			server.use(
				http.delete(ME, () => HttpResponse.error()),
				http.get(SESSION, () => HttpResponse.json({ status: 500 }, { status: 500 }))
			);
			const error = await failure(deleteAccount({ api }));
			expect(error.kind).toBe('network');
			expect(heard).toEqual([]);
			expect(session.isSignedIn).toBe(true);
			expect(session.accountDeleted).toBeNull();
		});
	});

	describe('session.markDeleted', () => {
		it('keeps which notice to show, and clears expired', () => {
			session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
			session.expire(session.mark());
			session.markDeleted('maybe');
			expect(session.accountDeleted).toBe('maybe');
			expect(session.expired).toBe(false);
			session.markDeleted('deleted');
			expect(session.accountDeleted).toBe('deleted');
		});

		it('is cleared by apply and by reset', () => {
			session.markDeleted('maybe');
			session.apply({ status: 'signed_out' });
			expect(session.accountDeleted).toBeNull();
			session.markDeleted('maybe');
			session.reset();
			expect(session.accountDeleted).toBeNull();
		});
	});
});

describe('when the answer is unclear', () => {
	let api: ReturnType<typeof cookieJarApi>;
	let heard: (string | null)[];
	let expiredCalls: number;
	let stopDevice: () => void;

	beforeEach(async () => {
		expiredCalls = 0;
		({ api, heard, stop: stopDevice } = await openSignedInDevice(() => void expiredCalls++));
	});

	afterEach(() => {
		stopDevice();
		session.reset();
	});

	describe('deleteAccount when the answer is unclear', () => {
		it('ends the account as maybe deleted when a second try gets a 401', async () => {
			// The first try times out before the backend commits, and the check still says signed in.
			server.use(http.delete(ME, () => HttpResponse.error(), { once: true }));
			const first = await failure(deleteAccount({ api }));
			expect(first.kind).toBe('network');
			expect(session.isSignedIn).toBe(true);

			// Then the slow backend deletes the account and ends its sessions. The player tries again.
			mockStore.deleteAccount(VERIFIED_EMAIL);
			await expect(deleteAccount({ api })).resolves.toBe('maybe');

			expect(expiredCalls).toBe(1);
			expect(heard).toEqual([VERIFIED_EMAIL]);
			expect(session.isSignedIn).toBe(false);
			expect(session.accountDeleted).toBe('maybe');
			expect(session.expired).toBe(false);
		});

		it('ends the account as maybe deleted when a raced 401 signed out first and no answer came', async () => {
			server.use(
				http.delete(ME, async () => {
					mockStore.deleteAccount(VERIFIED_EMAIL);
					// A request that raced the delete gets its 401 and expires the session here.
					const raced = await api.open.GET('/api/v1/accounts/me');
					expect(raced.response.status).toBe(401);
					return HttpResponse.error();
				}),
				// The device is already known to be signed out, so the check is not needed.
				http.get(SESSION, () => HttpResponse.json({ status: 500 }, { status: 500 }))
			);
			await expect(deleteAccount({ api })).resolves.toBe('maybe');

			expect(heard).toEqual([VERIFIED_EMAIL]);
			expect(session.isSignedIn).toBe(false);
			expect(session.accountDeleted).toBe('maybe');
			expect(session.expired).toBe(false);
		});

		it.each([502, 504])(
			'ends the account as maybe deleted on a %i after the backend committed',
			async (status) => {
				server.use(
					http.delete(ME, () => {
						mockStore.deleteAccount(VERIFIED_EMAIL);
						return proxyPage(status);
					})
				);
				await expect(deleteAccount({ api })).resolves.toBe('maybe');

				expect(heard).toEqual([VERIFIED_EMAIL]);
				expect(session.isSignedIn).toBe(false);
				expect(session.accountDeleted).toBe('maybe');
				expect(session.expired).toBe(false);
			}
		);

		it('throws the server error when a 502 comes while still signed in', async () => {
			server.use(http.delete(ME, () => proxyPage(502)));
			const error = await failure(deleteAccount({ api }));

			expect(error.kind).toBe('server');
			expect(error.status).toBe(502);
			expect(heard).toEqual([]);
			expect(session.isSignedIn).toBe(true);
			expect(session.accountDeleted).toBeNull();
		});
	});
});

describe('when the memory of an unclear try is cleared', () => {
	let api: ReturnType<typeof cookieJarApi>;
	let heard: (string | null)[];
	let stops: (() => void)[];

	beforeEach(() => {
		api = cookieJarApi();
		resetBootstrap();
		session.reset();
		heard = [];
		stops = [onSignOut((email) => heard.push(email)), watchSessionExpiry(() => {}, { api })];
	});

	afterEach(() => {
		for (const stop of stops) stop();
		session.reset();
	});

	/** A proxy's 502 page: the DELETE never reached the backend. */
	const badGateway = () => proxyPage(502);

	const expectPlainExpiry = () => expectPlainExpiryOf(api, heard);

	/** A delete try with an unclear answer while still signed in: this page remembers it. */
	async function unclearTry(): Promise<void> {
		server.use(http.delete(ME, badGateway, { once: true }));
		const first = await failure(deleteAccount({ api }));
		expect(first.status).toBe(502);
		expect(session.isSignedIn).toBe(true);
	}

	/** The session ends on the backend, and this device hears it. */
	async function sessionEnds(): Promise<void> {
		mockStore.logout();
		const raced = await api.open.GET('/api/v1/accounts/me');
		expect(raced.response.status).toBe(401);
		expect(session.expired).toBe(true);
	}

	it('treats a 401 as a plain expiry after a 409 for a staff account', async () => {
		await login({ email: STAFF_EMAIL, password: MOCK_PASSWORD }, { api });
		await authenticateMfa(MOCK_TOTP_CODE, { api });
		await reauthenticateMfa(MOCK_TOTP_CODE, { api });
		heard = [];
		await unclearTry();

		// The next try reaches the backend, which never deletes a staff account.
		const refused = await failure(deleteAccount({ api }));
		expect(refused.status).toBe(409);
		expect(mockStore.accountByEmail(STAFF_EMAIL)).toBeDefined();

		// Later the session ends on the backend, and the player presses Delete again.
		mockStore.logout();
		await expectPlainExpiry();
	});

	it('treats a 401 as a plain expiry after a new sign-in with a two-factor code', async () => {
		await login({ email: TWO_FACTOR_EMAIL, password: MOCK_PASSWORD }, { api });
		await authenticateMfa(MOCK_TOTP_CODE, { api });
		await reauthenticate(MOCK_PASSWORD, { api });
		heard = [];
		await unclearTry();

		// The session ends, and the player signs in again: password, then the code.
		await sessionEnds();
		const waiting = await login({ email: TWO_FACTOR_EMAIL, password: MOCK_PASSWORD }, { api });
		expect(waiting.status).toBe('pending_mfa');
		await authenticateMfa(MOCK_TOTP_CODE, { api });
		expect(session.isSignedIn).toBe(true);

		// Later that session ends on the backend too, and the player presses Delete.
		mockStore.logout();
		await expectPlainExpiry();
	});

	it('treats a 401 as a plain expiry after a sign-up answered with a signed-in session', async () => {
		await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
		await reauthenticate(MOCK_PASSWORD, { api });
		heard = [];
		await unclearTry();

		// The session ends here. The player signs in again in another tab, then sends this page's
		// sign-up form. The backend answers 409 with the session it has: signed in with that email.
		// The mock sign-up never signs in by itself (a new account must verify first), so this is
		// the path where a sign-up ends signed in.
		await sessionEnds();
		expect(mockStore.login(VERIFIED_EMAIL, MOCK_PASSWORD)).toBe('ok');
		const state = await signup(
			{
				birth_year: 1990,
				birth_month: 6,
				gender_division: 'mens',
				first_name: 'Sam',
				last_name: 'Rivera',
				accepted_terms: true,
				accepted_privacy: true,
				email: VERIFIED_EMAIL,
				password: MOCK_PASSWORD
			},
			{ api }
		);
		expect(state).toMatchObject({ status: 'signed_in', email: VERIFIED_EMAIL });

		// Later that session ends on the backend too, and the player presses Delete.
		mockStore.logout();
		await expectPlainExpiry();
	});
});

describe('when the memory of an unclear try ends', () => {
	let api: ReturnType<typeof cookieJarApi>;
	let heard: (string | null)[];
	let stopDevice: () => void;

	beforeEach(async () => {
		({ api, heard, stop: stopDevice } = await openSignedInDevice());
	});

	afterEach(() => {
		stopDevice();
		vi.useRealTimers();
		session.reset();
	});

	/** A proxy's 502 page: the DELETE never reached the backend. */
	const badGateway = () => proxyPage(502);

	const expectPlainExpiry = () => expectPlainExpiryOf(api, heard);

	it('treats a 401 as a plain expiry after a new sign-in with the same email', async () => {
		server.use(http.delete(ME, badGateway, { once: true }));
		const first = await failure(deleteAccount({ api }));
		expect(first.status).toBe(502);
		expect(session.isSignedIn).toBe(true);

		// The session ends on the backend, the device hears it, and the player signs in again.
		mockStore.logout();
		const raced = await api.open.GET('/api/v1/accounts/me');
		expect(raced.response.status).toBe(401);
		expect(session.expired).toBe(true);
		await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
		expect(session.isSignedIn).toBe(true);

		// Later that session ends on the backend too, and the player presses Delete.
		mockStore.logout();
		await expectPlainExpiry();
	});

	it('treats a 401 as a plain expiry once the unclear try is older than the limit', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const start = Date.now();
		server.use(http.delete(ME, () => HttpResponse.error(), { once: true }));
		const first = await failure(deleteAccount({ api }));
		expect(first.kind).toBe('network');
		expect(session.isSignedIn).toBe(true);

		// Eleven minutes later the session has ended on the backend, and the player tries again.
		vi.setSystemTime(start + 11 * 60 * 1000);
		mockStore.logout();
		await expectPlainExpiry();
	});
});

describe('when a refusal comes between tries', () => {
	let api: ReturnType<typeof cookieJarApi>;
	let heard: (string | null)[];
	let stopDevice: () => void;

	beforeEach(async () => {
		({ api, heard, stop: stopDevice } = await openSignedInDevice());
	});

	afterEach(() => {
		stopDevice();
		session.reset();
	});

	it.each([
		['a 429', 429, throttled],
		['a 403', 403, reauthenticationRequiredOpen]
	])(
		'ends the account as maybe deleted on a 401 after %s between tries',
		async (_name, status, refusal) => {
			// The first try times out while the backend is slow, and the device is still signed in.
			server.use(http.delete(ME, () => HttpResponse.error(), { once: true }));
			const first = await failure(deleteAccount({ api }));
			expect(first.kind).toBe('network');
			expect(session.isSignedIn).toBe(true);

			// The second try is refused.
			server.use(http.delete(ME, () => refusal(), { once: true }));
			const second = await failure(deleteAccount({ api }));
			expect(second.status).toBe(status);
			expect(session.isSignedIn).toBe(true);

			// Then the slow first try commits, and the player tries again.
			mockStore.deleteAccount(VERIFIED_EMAIL);
			await expect(deleteAccount({ api })).resolves.toBe('maybe');

			expect(heard).toEqual([VERIFIED_EMAIL]);
			expect(session.isSignedIn).toBe(false);
			expect(session.accountDeleted).toBe('maybe');
			expect(session.expired).toBe(false);
		}
	);
});
