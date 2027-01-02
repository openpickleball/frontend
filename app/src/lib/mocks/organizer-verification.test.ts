/**
 * The mock verification operations (#424), through the real client: `get_club`,
 * `request_organizer_verification`, `get_organizer_verification_request`,
 * `check_organizer_verification_request` and `update_organizer_verification_request`. They follow
 * the backend's order: two-factor, a recent two-factor step, the form (422), then the state (409).
 * Made-up organizers, clubs and links only.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	GRANTED_CLUB,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	THISTLE_BAY,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { findClub } from './clubs';
import { mockStore } from './store';

useMockApi();

async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	return api;
}

const FORM = {
	website: 'https://saltmarsh.example',
	event_links: ['https://saltmarsh.example/events/ladder'],
	events_per_month: 4,
	matches_per_month: 120,
	submission_method: 'platform' as const,
	platform_name: 'Brackethub (made up)',
	clubs: [GRANTED_CLUB],
	note: 'A weekly ladder.',
	attests_honest_results: true,
	attests_void_and_unverify: true
};

const path = (code: string) => ({ params: { path: { code } } });
const GET = '/api/v1/organizer/organizers/{code}/verification-request' as const;
const CHECKS = '/api/v1/organizer/organizers/{code}/verification-request/checks' as const;

/** A two-factor account with a new, unverified organizer of its own. */
async function newOrganizer() {
	const api = await signedIn(TWO_FACTOR_EMAIL);
	const created = await api.open.POST('/api/v1/organizer/organizers', {
		body: { name: 'Saltmarsh Open Play' }
	});
	return { api, code: created.data?.organizer as string };
}

describe('get_club', () => {
	it('gives a club its public profile, and 404 for an unknown code', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		const found = await api.open.GET('/api/v1/clubs/{code}', path(GRANTED_CLUB));
		expect(found.data).toEqual({
			club: GRANTED_CLUB,
			name: 'Juniper Court Club',
			city: 'Brindlequay',
			region: 'North Fen',
			picture: null,
			taken_down: false,
			member_count: 6,
			is_member: false
		});
		const unknown = await api.open.GET('/api/v1/clubs/{code}', path('C-ZZZZ-0000'));
		expect(unknown.response.status).toBe(404);
	});
});

describe('the verification request', () => {
	it('is a 404 until a request is sent, then shows its checks and the value to publish', async () => {
		const { api, code } = await newOrganizer();
		expect((await api.open.GET(GET, path(code))).response.status).toBe(404);
		const sent = await api.open.POST(GET, { ...path(code), body: FORM });
		expect(sent.response.status).toBe(201);
		expect(sent.data).toEqual({ organizer: code, created_at: expect.any(String) });
		const first = await api.open.GET(GET, path(code));
		expect(first.data).toMatchObject({
			organizer: code,
			domain_check: 'not_run',
			listing_check: 'not_run',
			listings_checked_at: null,
			dns_record_name: '_open-verification',
			well_known_path: '/.well-known/open-verification.txt',
			question: null
		});
		expect(first.data?.expected_value).toBe(`open-verification=${first.data?.domain_token}`);
		// The checks run in the background: a later read has them.
		const later = await api.open.GET(GET, path(code));
		expect(later.data).toMatchObject({ domain_check: 'failed', listing_check: 'passed' });
		expect(later.data?.listings_checked_at).toEqual(expect.any(String));
		// The membership now says a request is open.
		const list = await api.open.GET('/api/v1/organizer/organizers');
		expect(list.data?.find((m) => m.organizer === code)?.verification_requested).toBe(true);
	});

	it('is a 409 when a request is already open', async () => {
		const { api, code } = await newOrganizer();
		await api.open.POST(GET, { ...path(code), body: FORM });
		const again = await api.open.POST(GET, { ...path(code), body: FORM });
		expect(again.response.status).toBe(409);
	});

	it('answers 403 mfa_required to an admin without two-factor, and 404 to a non-admin', async () => {
		const noMfa = await signedIn(ORGANIZER_EMAIL);
		const refused = await noMfa.open.GET(GET, path(THISTLE_BAY));
		expect(refused.response.status).toBe(403);
		const manager = await signedIn(MANAGER_EMAIL);
		// A match manager of a verified organizer is not an admin there.
		const other = await manager.open.GET(GET, path('G-K7MQ-2RD4'));
		expect(other.response.status).toBe(404);
	});

	it('wants a recent two-factor step, then checks the form with the backend field paths', async () => {
		const { api, code } = await newOrganizer();
		mockStore.ageSteps();
		const old = await api.open.POST(GET, { ...path(code), body: FORM });
		expect(old.response.status).toBe(403);
		expect(old.error?.code).toBe('reauthentication_required');
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		const bad = await api.open.POST(GET, {
			...path(code),
			body: {
				...FORM,
				website: 'http://plain.example',
				event_links: ['https://ok.example', 'ftp://nope.example'],
				attests_void_and_unverify: false,
				clubs: ['C-ZZZZ-0000']
			}
		});
		expect(bad.response.status).toBe(422);
		const fields = bad.error?.errors.map((e) => e.field);
		expect(fields).toEqual(
			expect.arrayContaining([
				'body.website',
				'body.event_links.1',
				'body.attests_void_and_unverify'
			])
		);
		// Nothing was created by the refused forms.
		expect((await api.open.GET(GET, path(code))).response.status).toBe(404);
		const unknownClub = await api.open.POST(GET, {
			...path(code),
			body: { ...FORM, clubs: ['C-ZZZZ-0000'] }
		});
		expect(unknownClub.response.status).toBe(422);
		expect(unknownClub.error?.errors[0].field).toBe('body.clubs');
	});
});

describe('Check again', () => {
	it('starts the checks, and the next reads show them; a few runs an hour, then 429', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const before = await api.open.GET(GET, path(THISTLE_BAY));
		expect(before.data?.listing_check).toBe('passed');
		const started = await api.open.POST(CHECKS, path(THISTLE_BAY));
		expect(started.response.status).toBe(202);
		expect(started.data?.listing_check).toBe('not_run');
		const done = await api.open.GET(GET, path(THISTLE_BAY));
		expect(done.data?.listing_check).toBe('passed');
		expect(done.data?.listings_checked_at).not.toBe(before.data?.listings_checked_at);
		await api.open.POST(CHECKS, path(THISTLE_BAY));
		await api.open.POST(CHECKS, path(THISTLE_BAY));
		const over = await api.open.POST(CHECKS, path(THISTLE_BAY));
		expect(over.response.status).toBe(429);
		expect(over.response.headers.get('Retry-After')).toBe('1800');
	});
});

describe("answering a moderator's question", () => {
	it('shows the question, takes the whole form, and clears it', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const open = await api.open.GET(GET, path(THISTLE_BAY));
		expect(open.data?.question).toEqual({
			note: expect.stringContaining('listing links'),
			asked_at: expect.any(String),
			answer_by: '2026-12-18T15:00:00Z'
		});
		const partial = await api.open.PATCH(GET, {
			...path(THISTLE_BAY),
			body: { note: 'x' } as unknown as typeof FORM
		});
		expect(partial.response.status).toBe(422);
		const answered = await api.open.PATCH(GET, { ...path(THISTLE_BAY), body: FORM });
		expect(answered.response.status).toBe(200);
		expect(answered.data?.question).toBeNull();
		// With no question open, another answer is a 409.
		const again = await api.open.PATCH(GET, { ...path(THISTLE_BAY), body: FORM });
		expect(again.response.status).toBe(409);
	});
});

describe('the form a read returns', () => {
	it('is the one sent, then the one that answered, with no club that was taken down', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const answered = await api.open.PATCH(GET, {
			...path(THISTLE_BAY),
			body: { ...FORM, clubs: [GRANTED_CLUB.toLowerCase()], note: ' A weekly ladder. ' }
		});
		expect(answered.data?.form).toEqual(FORM);
		expect((await api.open.GET(GET, path(THISTLE_BAY))).data?.form).toEqual(FORM);
		findClub(mockStore, GRANTED_CLUB)!.takenDown = true;
		expect((await api.open.GET(GET, path(THISTLE_BAY))).data?.form.clubs).toEqual([]);
	});
});

describe('the under-13 statement an older app still sends', () => {
	it('is accepted with any value and never returned', async () => {
		const { api, code } = await newOrganizer();
		const sent = await api.open.POST(GET, {
			...path(code),
			body: { ...FORM, attests_no_players_under_13: false }
		});
		expect(sent.response.status).toBe(201);
		expect((await api.open.GET(GET, path(code))).data?.form).not.toHaveProperty(
			'attests_no_players_under_13'
		);
	});
});

describe('withdraw_organizer_verification_request', () => {
	it('closes the open request, then answers 404, and a new request gets a new value', async () => {
		const { api, code } = await newOrganizer();
		const body = FORM;
		await api.open.POST(GET, { ...path(code), body });
		const before = await api.open.GET(GET, path(code));
		const old = before.data?.expected_value;
		expect(old).toBeTruthy();
		const done = await api.open.DELETE(GET, path(code));
		expect(done.response.status).toBe(204);
		expect((await api.open.GET(GET, path(code))).response.status).toBe(404);
		expect((await api.open.DELETE(GET, path(code))).response.status).toBe(404);
		await api.open.POST(GET, { ...path(code), body });
		const again = await api.open.GET(GET, path(code));
		expect(again.data?.expected_value).not.toBe(old);
	});

	it('answers 429 after the daily limit, and a withdrawal does not count', async () => {
		const { api, code } = await newOrganizer();
		const body = FORM;
		for (let sent = 0; sent < 5; sent++) {
			expect((await api.open.POST(GET, { ...path(code), body })).response.status).toBe(201);
			expect((await api.open.DELETE(GET, path(code))).response.status).toBe(204);
		}
		const sixth = await api.open.POST(GET, { ...path(code), body });
		expect(sixth.response.status).toBe(429);
		expect(sixth.response.headers.get('Retry-After')).toBeTruthy();
	});
});
