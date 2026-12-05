/**
 * The agreements hold (backend ADR 0082): a 403 `agreements_required` from any call reads
 * `get_agreements` once, and `accept` sends the pending ones. Against the mocks, with made-up
 * accounts only.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '#lib/api/index.js';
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

useMockApi();

const AGREEMENTS_PATH = '*/api/v1/accounts/me/agreements';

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
						{ agreement: 'privacy_policy', current_version: 8, accepted_version: 7, pending: true }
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
						{ agreement: 'privacy_policy', current_version: 8, accepted_version: 8, pending: false }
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
