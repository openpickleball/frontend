/**
 * The agreements hold (backend ADR 0082): a 403 `agreements_required` from any call reads
 * `get_agreements` once, and `accept` sends the pending ones. Against the mocks, with made-up
 * accounts only. The groups after the first are review findings, each with the case it fixed.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApi, type Api } from '#lib/api/index.js';
import {
	AGREEMENTS_BOTH_EMAIL,
	AGREEMENTS_PRIVACY_EMAIL,
	MOCK_PASSWORD,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { agreements, watchAgreementsRequired } from './agreements.svelte';
import { session } from './session.svelte';
import { AGREEMENTS_PATH, BASE, HELD, list } from './testing/agreements';

useMockApi();

describe('the hold against the mocks', () => {
	let api: Api;
	let accepted: ReturnType<typeof vi.fn<() => void>>;
	let stop: () => void;

	function signIn(email: string): void {
		expect(mockStore.login(email, MOCK_PASSWORD)).toBe('ok');
		session.apply({ status: 'signed_in', email });
	}

	/** Wait until the store stops reading. */
	async function settled(): Promise<void> {
		await vi.waitFor(() => expect(agreements.status).not.toBe('loading'));
	}

	beforeEach(() => {
		api = cookieJarApi();
		accepted = vi.fn<() => void>();
		stop = watchAgreementsRequired(accepted, { api });
	});

	afterEach(() => {
		stop();
		agreements.reset();
		session.reset();
	});

	describe('a refusal', () => {
		it('reads the pending agreements and holds', async () => {
			signIn(AGREEMENTS_BOTH_EMAIL);
			await api.open.GET('/api/v1/me/matches');
			await settled();
			expect(agreements.status).toBe('held');
			expect(agreements.pending).toEqual(['terms_of_service', 'privacy_policy']);
		});

		it('lists only the one that changed', async () => {
			signIn(AGREEMENTS_PRIVACY_EMAIL);
			await api.open.GET('/api/v1/me/matches');
			await settled();
			expect(agreements.pending).toEqual(['privacy_policy']);
		});

		it('reads once for many refusals at the same time', async () => {
			let reads = 0;
			server.events.on('request:start', ({ request }) => {
				if (request.method === 'GET' && request.url.endsWith('/me/agreements')) reads++;
			});
			signIn(AGREEMENTS_BOTH_EMAIL);
			await Promise.all([
				api.open.GET('/api/v1/me/matches'),
				api.open.GET('/api/v1/me/notifications'),
				api.open.GET('/api/v1/me/player')
			]);
			await settled();
			// A refusal after the hold is known reads nothing either.
			await api.open.GET('/api/v1/me/matches');
			await settled();
			server.events.removeAllListeners();
			expect(reads).toBe(1);
			expect(agreements.status).toBe('held');
		});

		it('is ignored when nobody is signed in', async () => {
			mockStore.login(AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
			await api.open.GET('/api/v1/me/matches');
			await delay(20);
			expect(agreements.status).toBe('clear');
		});

		it('clears and reports accepted when the read shows nothing pending', async () => {
			signIn(VERIFIED_EMAIL);
			server.use(
				http.get('*/api/v1/me/matches', () =>
					HttpResponse.json(
						{ code: 'agreements_required', message: 'x', errors: [] },
						{ status: 403 }
					)
				)
			);
			await api.open.GET('/api/v1/me/matches');
			await vi.waitFor(() => expect(accepted).toHaveBeenCalledOnce());
			expect(agreements.status).toBe('clear');
		});

		it('shows an error when the read fails, and reads again on retry', async () => {
			signIn(AGREEMENTS_BOTH_EMAIL);
			server.use(
				http.get(AGREEMENTS_PATH, () => HttpResponse.json({}, { status: 500 }), { once: true })
			);
			await api.open.GET('/api/v1/me/matches');
			await settled();
			expect(agreements.status).toBe('error');
			expect(agreements.failure).toBe(
				'Something went wrong on our side. Wait a moment, then try again.'
			);
			await agreements.retry();
			expect(agreements.status).toBe('held');
			expect(agreements.failure).toBeNull();
		});

		it('drops the answer when another account signed in while it read', async () => {
			signIn(AGREEMENTS_BOTH_EMAIL);
			server.use(
				http.get(AGREEMENTS_PATH, async () => {
					await delay(50);
					return HttpResponse.json({
						agreements: [
							{
								agreement: 'terms_of_service',
								current_version: 3,
								accepted_version: 2,
								pending: true
							},
							{
								agreement: 'privacy_policy',
								current_version: 8,
								accepted_version: 7,
								pending: true
							}
						]
					});
				})
			);
			await api.open.GET('/api/v1/me/matches');
			session.apply({ status: 'signed_out' });
			agreements.reset();
			session.apply({ status: 'signed_in', email: VERIFIED_EMAIL });
			await delay(120);
			expect(agreements.status).toBe('clear');
			expect(agreements.pending).toEqual([]);
		});
	});

	describe('accept', () => {
		async function held(email = AGREEMENTS_BOTH_EMAIL): Promise<void> {
			signIn(email);
			await api.open.GET('/api/v1/me/matches');
			await settled();
			expect(agreements.status).toBe('held');
		}

		it('sends the pending ones, clears the hold and reports accepted', async () => {
			await held();
			await agreements.accept({ terms_of_service: true, privacy_policy: true });
			expect(agreements.status).toBe('clear');
			expect(accepted).toHaveBeenCalledOnce();
			expect((await api.open.GET('/api/v1/me/matches')).response.status).toBe(200);
		});

		it('sends only the field of the one pending agreement', async () => {
			let body: unknown;
			server.events.on('request:start', async ({ request }) => {
				if (request.method === 'POST' && request.url.endsWith('/me/agreements')) {
					body = await request.clone().json();
				}
			});
			await held(AGREEMENTS_PRIVACY_EMAIL);
			await agreements.accept({ terms_of_service: true, privacy_policy: true });
			server.events.removeAllListeners();
			expect(body).toEqual({ accepted_privacy: true });
			expect(agreements.status).toBe('clear');
		});

		it('shows an error on an unticked box and sends nothing', async () => {
			await held();
			const sent = vi.fn();
			server.events.on('request:start', ({ request }) => {
				if (request.method === 'POST') sent();
			});
			await agreements.accept({ terms_of_service: true, privacy_policy: false });
			server.events.removeAllListeners();
			expect(sent).not.toHaveBeenCalled();
			expect(agreements.fieldErrors).toEqual({ privacy_policy: 'Accept the Privacy Policy.' });
			expect(agreements.status).toBe('held');
			expect(accepted).not.toHaveBeenCalled();
		});

		it('shows a 422 on its fields', async () => {
			await held();
			server.use(
				http.post(AGREEMENTS_PATH, () =>
					HttpResponse.json(
						{
							code: 'validation_error',
							message: 'The request is not valid.',
							errors: [
								{
									field: 'body.accepted_terms',
									code: 'required',
									message: 'Accept the Terms of Service.'
								}
							]
						},
						{ status: 422 }
					)
				)
			);
			await agreements.accept({ terms_of_service: true, privacy_policy: true });
			expect(agreements.fieldErrors).toEqual({ terms_of_service: 'Accept the Terms of Service.' });
			expect(agreements.status).toBe('held');
			expect(agreements.submitting).toBe(false);
		});

		it('keeps the notice with a plain message on a server failure', async () => {
			await held();
			server.use(http.post(AGREEMENTS_PATH, () => HttpResponse.json({}, { status: 500 })));
			await agreements.accept({ terms_of_service: true, privacy_policy: true });
			expect(agreements.status).toBe('held');
			expect(agreements.failure).toBe(
				'Something went wrong on our side. Wait a moment, then try again.'
			);
			expect(agreements.pending).toEqual(['terms_of_service', 'privacy_policy']);
			expect(accepted).not.toHaveBeenCalled();
		});

		it('keeps the notice with a plain message when there is no answer', async () => {
			await held();
			server.use(http.post(AGREEMENTS_PATH, () => HttpResponse.error()));
			await agreements.accept({ terms_of_service: true, privacy_policy: true });
			expect(agreements.status).toBe('held');
			expect(agreements.failure).toBe(
				"We can't reach the server. Check your connection and try again."
			);
		});

		it('keeps the notice with the new list when a version moved during the accept', async () => {
			await held(AGREEMENTS_PRIVACY_EMAIL);
			server.use(
				http.post(AGREEMENTS_PATH, () =>
					HttpResponse.json({
						agreements: [
							{
								agreement: 'terms_of_service',
								current_version: 4,
								accepted_version: 3,
								pending: true
							},
							{
								agreement: 'privacy_policy',
								current_version: 8,
								accepted_version: 8,
								pending: false
							}
						]
					})
				)
			);
			await agreements.accept({ privacy_policy: true });
			expect(agreements.status).toBe('held');
			expect(agreements.pending).toEqual(['terms_of_service']);
			expect(accepted).not.toHaveBeenCalled();
		});

		it('drops the answer when the player signed out while it was sent', async () => {
			await held();
			server.use(
				http.post(AGREEMENTS_PATH, async () => {
					await delay(50);
					return HttpResponse.json({ agreements: [] });
				})
			);
			const sending = agreements.accept({ terms_of_service: true, privacy_policy: true });
			session.apply({ status: 'signed_out' });
			agreements.reset();
			await sending;
			expect(accepted).not.toHaveBeenCalled();
			expect(agreements.status).toBe('clear');
			expect(agreements.submitting).toBe(false);
		});
	});

	describe('reset', () => {
		it('forgets the hold, so the next account starts clear', async () => {
			signIn(AGREEMENTS_BOTH_EMAIL);
			await api.open.GET('/api/v1/me/matches');
			await settled();
			agreements.reset();
			expect(agreements.status).toBe('clear');
			expect(agreements.pending).toEqual([]);
			expect(agreements.fieldErrors).toEqual({});
			expect(agreements.failure).toBeNull();
		});

		it('lets a new refusal read again', async () => {
			signIn(AGREEMENTS_BOTH_EMAIL);
			await api.open.GET('/api/v1/me/matches');
			await settled();
			agreements.reset();
			await api.open.GET('/api/v1/me/matches');
			await settled();
			expect(agreements.status).toBe('held');
		});
	});
});

describe('background reads', () => {
	afterEach(() => {
		agreements.reset();
		session.reset();
	});

	describe('a hold that refused only background reads', () => {
		it('does not move the page revision', async () => {
			server.use(
				http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
				http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
				http.get(`${BASE}/api/v1/me/notifications`, () => HttpResponse.json(HELD, { status: 403 }))
			);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'background.read@example.com' });
			const stop = watchAgreementsRequired(() => {}, {
				api,
				background: ['/api/v1/me/notifications']
			});
			const before = agreements.revision;
			await api.open.GET('/api/v1/me/notifications', {
				params: { query: { limit: 20, offset: 0 } }
			});
			await vi.waitFor(() => expect(agreements.status).toBe('held'));
			agreements.ticked = { privacy_policy: true };
			await agreements.accept();
			stop();
			expect(agreements.status).toBe('clear');
			expect(agreements.revision).toBe(before);
		});
	});

	describe('a background read named with its query', () => {
		async function refuse(show: ('needs-you' | 'waiting' | 'disputed')[]): Promise<number> {
			server.use(
				http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
				http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
				http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
			);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'background.query@example.com' });
			const stop = watchAgreementsRequired(() => {}, {
				api,
				background: ['/api/v1/me/matches?show=needs-you']
			});
			const before = agreements.revision;
			await api.open.GET('/api/v1/me/matches', {
				params: { query: { show, limit: 100, offset: 0 } }
			});
			await vi.waitFor(() => expect(agreements.status).toBe('held'));
			agreements.ticked = { privacy_policy: true };
			await agreements.accept();
			stop();
			expect(agreements.status).toBe('clear');
			return agreements.revision - before;
		}

		it("counts Needs you's read of show=needs-you as background, whatever its paging", async () => {
			expect(await refuse(['needs-you'])).toBe(0);
		});

		it("counts the page's own read of the same path with other states as the page's", async () => {
			expect(await refuse(['needs-you', 'waiting'])).toBe(1);
			agreements.reset();
			expect(await refuse(['disputed'])).toBe(1);
		});
	});
});

describe('a hold the list does not explain', () => {
	afterEach(() => {
		agreements.reset();
		session.reset();
	});

	function heldEverywhere(list: unknown[]) {
		let reads = 0;
		server.use(
			http.get(`${BASE}/api/v1/accounts/me/agreements`, () => {
				reads++;
				return HttpResponse.json({ agreements: list });
			}),
			http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
		);
		return () => reads;
	}

	describe('a hold the agreements list does not explain', () => {
		it('reruns the blocked loads at most once, then shows an error', async () => {
			const reads = heldEverywhere([]);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'held.loop@example.com' });
			// Each rerun asks again, as the layout's loads do. Capped here, so a loop fails the test
			// instead of hanging it.
			const accepted = vi.fn<() => void>(() => {
				if (accepted.mock.calls.length <= 5) void api.open.GET('/api/v1/me/matches');
			});
			const stop = watchAgreementsRequired(accepted, { api });
			await api.open.GET('/api/v1/me/matches');
			await delay(300);
			stop();
			expect(accepted).toHaveBeenCalledOnce();
			expect(reads()).toBeLessThanOrEqual(2);
			expect(agreements.status).toBe('error');
			expect(agreements.failure).not.toBeNull();
		});

		it('does not count an agreement it does not know as accepted', async () => {
			heldEverywhere([
				{ agreement: 'community_rules', current_version: 2, accepted_version: 1, pending: true }
			]);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'held.unknown@example.com' });
			const accepted = vi.fn();
			const stop = watchAgreementsRequired(accepted, { api });
			await api.open.GET('/api/v1/me/matches');
			await delay(100);
			stop();
			expect(accepted).not.toHaveBeenCalled();
			expect(agreements.status).not.toBe('clear');
		});
	});
});

describe('another tab accepted first', () => {
	afterEach(() => {
		agreements.reset();
		session.reset();
	});

	describe('an accept refused because another tab accepted first', () => {
		it('ends the hold as an accept', async () => {
			let reads = 0;
			server.use(
				http.get(`${BASE}/api/v1/accounts/me/agreements`, () =>
					HttpResponse.json(list(++reads === 1))
				),
				http.post(`${BASE}/api/v1/accounts/me/agreements`, () =>
					HttpResponse.json(
						{
							code: 'validation_error',
							message: 'The request is not valid.',
							errors: [
								{
									field: 'body.accepted_terms',
									code: 'required',
									message: 'Accept the Terms of Service.'
								}
							]
						},
						{ status: 422 }
					)
				),
				http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
			);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'tab.b@example.com' });
			const onAccepted = vi.fn<() => void>();
			const stop = watchAgreementsRequired(onAccepted, { api });
			await api.open.GET('/api/v1/me/matches');
			await vi.waitFor(() => expect(agreements.status).toBe('held'));
			const before = agreements.accepted;
			agreements.ticked = { privacy_policy: true };
			await agreements.accept();
			stop();
			expect(agreements.status).toBe('clear');
			expect(agreements.accepted).toBe(before + 1);
			expect(onAccepted).toHaveBeenCalledOnce();
		});
	});
});

describe('the revision', () => {
	afterEach(() => {
		agreements.reset();
		session.reset();
	});

	async function heldThenAccepted(refuse: () => Promise<unknown>): Promise<void> {
		await refuse();
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
		agreements.ticked = { privacy_policy: true };
		await agreements.accept();
		expect(agreements.status).toBe('clear');
	}

	describe('the page revision after an accept', () => {
		it('moves on when the hold refused a read', async () => {
			server.use(
				http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
				http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
				http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
			);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'revision.read@example.com' });
			const stop = watchAgreementsRequired(() => {}, { api });
			const before = agreements.revision;
			await heldThenAccepted(() => api.open.GET('/api/v1/me/matches'));
			stop();
			expect(agreements.revision).toBe(before + 1);
		});

		it('stays when the hold refused only a change', async () => {
			server.use(
				http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
				http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
				http.post(`${BASE}/api/v1/organizer/events`, () => HttpResponse.json(HELD, { status: 403 }))
			);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'revision.change@example.com' });
			const stop = watchAgreementsRequired(() => {}, { api });
			const before = agreements.revision;
			await heldThenAccepted(() =>
				api.open.POST('/api/v1/organizer/events', { body: {} as never })
			);
			stop();
			expect(agreements.revision).toBe(before);
		});
	});
});

describe('a list that changed', () => {
	let api: Api;
	let stop: () => void;

	beforeEach(() => {
		api = cookieJarApi();
		stop = watchAgreementsRequired(() => {}, { api });
	});

	afterEach(() => {
		stop();
		agreements.reset();
		session.reset();
	});

	describe('an accept refused for an agreement not on screen', () => {
		it('reads the list again and shows it unticked', async () => {
			expect(mockStore.login(AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD)).toBe('ok');
			session.apply({ status: 'signed_in', email: AGREEMENTS_PRIVACY_EMAIL });
			await api.open.GET('/api/v1/me/matches');
			await vi.waitFor(() => expect(agreements.status).toBe('held'));
			expect(agreements.pending).toEqual(['privacy_policy']);

			mockStore.moveAgreementVersion('terms_of_service');
			agreements.ticked = { privacy_policy: true };
			await agreements.accept();
			await vi.waitFor(() =>
				expect(agreements.pending).toEqual(['terms_of_service', 'privacy_policy'])
			);

			expect(agreements.status).toBe('held');
			expect(agreements.ticked).toEqual({});
			expect(agreements.failure).toBeNull();
			expect(agreements.listChanged).toBe(true);
		});
	});
});

describe('the ticks', () => {
	let api: Api;
	let stop: () => void;

	async function held(email: string): Promise<void> {
		expect(mockStore.login(email, MOCK_PASSWORD)).toBe('ok');
		session.apply({ status: 'signed_in', email });
		await api.open.GET('/api/v1/me/matches');
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
	}

	beforeEach(() => {
		api = cookieJarApi();
		stop = watchAgreementsRequired(() => {}, { api });
	});

	afterEach(() => {
		stop();
		agreements.reset();
		session.reset();
	});

	describe('the ticked boxes', () => {
		it('start unticked on a new hold after an accept', async () => {
			await held(AGREEMENTS_PRIVACY_EMAIL);
			agreements.ticked = { privacy_policy: true };
			await agreements.accept();
			expect(agreements.status).toBe('clear');
			mockStore.moveAgreementVersion('privacy_policy');
			await api.open.GET('/api/v1/me/matches');
			await vi.waitFor(() => expect(agreements.status).toBe('held'));
			expect(agreements.ticked).toEqual({});
		});

		it('are cleared when the list changed during the accept', async () => {
			await held(AGREEMENTS_PRIVACY_EMAIL);
			agreements.ticked = { privacy_policy: true };
			server.use(
				http.post(AGREEMENTS_PATH, () =>
					HttpResponse.json({
						agreements: [
							{
								agreement: 'terms_of_service',
								current_version: 4,
								accepted_version: 3,
								pending: true
							},
							{
								agreement: 'privacy_policy',
								current_version: 9,
								accepted_version: 8,
								pending: true
							}
						]
					})
				)
			);
			await agreements.accept();
			expect(agreements.status).toBe('held');
			expect(agreements.ticked).toEqual({});
		});

		it('stay ticked after a failed accept of the same list', async () => {
			await held(AGREEMENTS_BOTH_EMAIL);
			agreements.ticked = { terms_of_service: true, privacy_policy: true };
			server.use(http.post(AGREEMENTS_PATH, () => HttpResponse.json({}, { status: 500 })));
			await agreements.accept();
			expect(agreements.failure).not.toBeNull();
			expect(agreements.ticked).toEqual({ terms_of_service: true, privacy_policy: true });
		});

		it('are cleared by a reset', async () => {
			await held(AGREEMENTS_BOTH_EMAIL);
			agreements.ticked = { terms_of_service: true };
			agreements.reset();
			expect(agreements.ticked).toEqual({});
		});
	});
});

describe('an unknown agreement field', () => {
	afterEach(() => {
		agreements.reset();
		session.reset();
	});

	const LIST = list(true);

	afterEach(() => {
		agreements.reset();
		session.reset();
	});

	describe('an accept refused on an agreement field the app does not know', () => {
		it('says it failed, keeps the ticks, and does not loop', async () => {
			let reads = 0;
			server.use(
				http.get(`${BASE}/api/v1/accounts/me/agreements`, () => {
					reads++;
					return HttpResponse.json(LIST);
				}),
				http.post(`${BASE}/api/v1/accounts/me/agreements`, () =>
					HttpResponse.json(
						{
							code: 'validation_error',
							message: 'The request is not valid.',
							errors: [{ field: 'body.accepted_rules', code: 'required', message: 'x' }]
						},
						{ status: 422 }
					)
				),
				http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
			);
			const api = createApi({ baseUrl: BASE });
			session.apply({ status: 'signed_in', email: 'unknown.field@example.com' });
			const stop = watchAgreementsRequired(() => {}, { api });
			await api.open.GET('/api/v1/me/matches');
			await vi.waitFor(() => expect(agreements.status).toBe('held'));
			agreements.ticked = { privacy_policy: true };
			await agreements.accept();
			await agreements.accept();
			stop();
			expect(agreements.status).toBe('held');
			expect(agreements.listChanged).toBe(false);
			expect(agreements.failure).not.toBeNull();
			expect(agreements.ticked).toEqual({ privacy_policy: true });
			expect(reads).toBeLessThanOrEqual(3);
		});
	});
});
