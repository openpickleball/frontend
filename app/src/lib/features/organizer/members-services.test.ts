/**
 * An organizer's name, members and invites (frontend#517), against the mocks through the real
 * client. An invite, a role change and a removal ask for a two-factor step when the backend wants
 * one, and an answer that lands after another account signed in is dropped. Made-up organizers,
 * players and addresses only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import {
	ReauthCancelled,
	loadAccountState,
	reauthPrompt,
	session
} from '#lib/features/auth/index.js';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	MALLOWFEN,
	MEMBER_PLAYERS,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	SCORER_EMAIL,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import {
	AccountChanged,
	acceptInvite,
	changeMemberRole,
	inviteMember,
	listMembers,
	readMemberships,
	removeMember,
	renameOrganizer
} from './services.js';

useMockApi();

const codeOf = (email: string) => MEMBER_PLAYERS.find((p) => p.accountEmail === email)!.code;
const SCORER = codeOf(SCORER_EMAIL);
const CAPTAIN = codeOf(CAPTAIN_EMAIL);
const ORGANIZER = `/api/v1/organizer/organizers/${MALLOWFEN}`;
const MEMBERSHIPS = 'GET /api/v1/organizer/organizers';
const ACCEPT = 'POST /api/v1/organizer/invites/accept';
let api: Api;
let calls: string[];
/** Runs once the next answer is in, before the app reads it. Returning an error loses the answer. */
let afterAnswer: (() => void) | null;

function browserApi(): Api {
	const jar = new Map<string, string>();
	const withJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		calls.push(`${request.method} ${new URL(request.url).pathname}`);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		const run = afterAnswer;
		afterAnswer = null;
		run?.();
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: withJar, getCookies });
}

async function signIn(email: string) {
	mockStore.logout();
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
	session.apply({ status: 'signed_in', email });
	await loadAccountState({ api });
	calls.length = 0;
}

const otherAccountSignsIn = () => {
	afterAnswer = () => session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
};
const loseTheAnswer = () => {
	afterAnswer = () => {
		throw new TypeError('Failed to fetch');
	};
};
const promptOpens = () => vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
const own = (code: string) => session.organizers?.find((m) => m.organizer === code);

beforeEach(async () => {
	calls = [];
	afterAnswer = null;
	api = browserApi();
	session.reset();
	await signIn(CAPTAIN_EMAIL);
});
afterEach(() => {
	reauthPrompt.settle(false);
	session.reset();
});

describe('renameOrganizer', () => {
	it('sends one PATCH, and the memberships have the new name', async () => {
		await renameOrganizer(MALLOWFEN, 'Mallowfen Open Play', { api });
		expect(calls).toEqual([`PATCH ${ORGANIZER}`]);
		expect(own(MALLOWFEN)?.name).toBe('Mallowfen Open Play');
		expect(own(BRACKENMOOR)?.name).toBe('Brackenmoor Ladder');
	});

	it('asks for no code after an old two-factor step', async () => {
		mockStore.ageSteps();
		await renameOrganizer(MALLOWFEN, 'Mallowfen Open Play', { api });
		expect(reauthPrompt.request).toBeNull();
	});

	it('reads the memberships again on a 409 name_locked and on a 404', async () => {
		await expect(renameOrganizer(BRACKENMOOR, 'Other', { api })).rejects.toMatchObject({
			code: 'name_locked'
		});
		expect(calls).toContain(MEMBERSHIPS);
		calls.length = 0;
		mockStore.removeMembership(CAPTAIN_EMAIL, MALLOWFEN);
		await expect(renameOrganizer(MALLOWFEN, 'Other', { api })).rejects.toMatchObject({
			status: 404
		});
		expect(calls).toContain(MEMBERSHIPS);
		expect(own(MALLOWFEN)).toBeUndefined();
	});

	it('drops an answer for another account', async () => {
		otherAccountSignsIn();
		await expect(renameOrganizer(MALLOWFEN, 'Other', { api })).rejects.toBeInstanceOf(
			AccountChanged
		);
		expect(session.organizers).toBeNull();
	});
});

describe('listMembers', () => {
	it('gives the rows as the backend sends them, in one call', async () => {
		const rows = await listMembers(MALLOWFEN, { api });
		expect(rows).toEqual(mockStore.organizerMembers(CAPTAIN_EMAIL, MALLOWFEN));
		expect(calls).toEqual([`GET ${ORGANIZER}/members`]);
	});

	it('reads the memberships again on a 404, and drops an answer for another account', async () => {
		mockStore.removeMembership(CAPTAIN_EMAIL, MALLOWFEN);
		await expect(listMembers(MALLOWFEN, { api })).rejects.toMatchObject({ status: 404 });
		expect(own(MALLOWFEN)).toBeUndefined();
		otherAccountSignsIn();
		await expect(listMembers(BRACKENMOOR, { api })).rejects.toBeInstanceOf(AccountChanged);
	});

	it('passes mfa_required on', async () => {
		await signIn(ORGANIZER_EMAIL);
		await expect(listMembers(MALLOWFEN, { api })).rejects.toMatchObject({ code: 'mfa_required' });
	});
});

describe('inviteMember', () => {
	it('sends the address and the role once, and gives nothing back', async () => {
		const sent = await inviteMember(MALLOWFEN, 'new@example.com', 'admin', { api });
		expect(sent).toBeUndefined();
		expect(calls).toEqual([`POST ${ORGANIZER}/invites`]);
		expect(mockStore.state.organizerInvites!.at(-1)).toMatchObject({
			email: 'new@example.com',
			role: 'admin'
		});
	});

	it('asks for a code after an old step, and sends nothing on Cancel', async () => {
		mockStore.ageSteps();
		const call = inviteMember(MALLOWFEN, 'new@example.com', 'match_manager', { api });
		const refused = expect(call).rejects.toBeInstanceOf(ReauthCancelled);
		await promptOpens();
		expect(reauthPrompt.request?.methods).toEqual(['code']);
		reauthPrompt.settle(false);
		await refused;
		expect(mockStore.state.outbox).toEqual([]);

		const again = inviteMember(MALLOWFEN, 'new@example.com', 'match_manager', { api });
		await promptOpens();
		mockStore.state.session!.mfaAt = Date.now() / 1000;
		reauthPrompt.settle(true);
		await again;
		expect(mockStore.state.outbox).toHaveLength(1);
	});

	it('passes each refusal on, and reads the memberships again on a 404', async () => {
		for (const [status, code] of [
			[409, 'open_invites_limit'],
			[422, 'validation_error'],
			[429, 'throttled']
		] as const) {
			server.use(
				http.post(
					`*${ORGANIZER}/invites`,
					() => HttpResponse.json({ code, message: 'No.', errors: [] }, { status }),
					{ once: true }
				)
			);
			await expect(
				inviteMember(MALLOWFEN, 'new@example.com', 'admin', { api })
			).rejects.toMatchObject({ status });
		}
		expect(calls).not.toContain(MEMBERSHIPS);
		mockStore.removeMembership(CAPTAIN_EMAIL, MALLOWFEN);
		await expect(
			inviteMember(MALLOWFEN, 'new@example.com', 'admin', { api })
		).rejects.toMatchObject({ status: 404 });
		expect(calls).toContain(MEMBERSHIPS);
	});
});

describe('changeMemberRole', () => {
	it('gives the changed row, and leaves your own membership alone', async () => {
		const row = await changeMemberRole(MALLOWFEN, SCORER, 'admin', { api });
		expect(row).toMatchObject({ player: SCORER, role: 'admin', you: false });
		expect(calls).toEqual([`PATCH ${ORGANIZER}/members/${SCORER}`]);
		expect(own(MALLOWFEN)?.role).toBe('admin');
	});

	it('changes your own membership at once when the row is yours', async () => {
		mockStore.turnOnTwoFactor(SCORER_EMAIL);
		await changeMemberRole(MALLOWFEN, SCORER, 'admin', { api });
		await changeMemberRole(MALLOWFEN, CAPTAIN, 'match_manager', { api });
		expect(own(MALLOWFEN)?.role).toBe('match_manager');
		expect(own(BRACKENMOOR)?.role).toBe('admin');
	});

	it('asks for a code after an old step, and passes last_admin on', async () => {
		mockStore.ageSteps();
		const call = changeMemberRole(MALLOWFEN, CAPTAIN, 'match_manager', { api });
		const refused = expect(call).rejects.toMatchObject({ code: 'last_admin' });
		await promptOpens();
		mockStore.state.session!.mfaAt = Date.now() / 1000;
		reauthPrompt.settle(true);
		await refused;
	});
});

describe('removeMember', () => {
	it('sends one DELETE, and never reads the memberships by itself', async () => {
		await removeMember(MALLOWFEN, SCORER, { api });
		await expect(removeMember(MALLOWFEN, SCORER, { api })).rejects.toMatchObject({ status: 404 });
		const removal = `DELETE ${ORGANIZER}/members/${SCORER}`;
		expect(calls).toEqual([removal, removal]);
	});

	it('leaves the memberships alone when you leave, so the caller can go away first', async () => {
		mockStore.turnOnTwoFactor(SCORER_EMAIL);
		await changeMemberRole(MALLOWFEN, SCORER, 'admin', { api });
		await removeMember(MALLOWFEN, CAPTAIN, { api });
		expect(own(MALLOWFEN)).toBeDefined();
		expect((await readMemberships({ api })).map((m) => m.organizer)).toEqual([BRACKENMOOR]);
		expect(own(MALLOWFEN)).toBeDefined();
	});

	it('drops a refusal for another account', async () => {
		otherAccountSignsIn();
		await expect(removeMember(MALLOWFEN, CAPTAIN, { api })).rejects.toBeInstanceOf(AccountChanged);
	});
});

describe('acceptInvite', () => {
	const KEY = MOCK_KEYS.organizerInvite;

	it('sends the key once, in the body only, and the memberships have the new one', async () => {
		await signIn(VERIFIED_EMAIL);
		const joined = await acceptInvite(KEY, [], { api });
		expect(joined).toMatchObject({ organizer: BRACKENMOOR, role: 'match_manager', verified: true });
		expect(calls).toEqual([ACCEPT]);
		expect(own(BRACKENMOOR)).toBeDefined();
	});

	it('reads the memberships into the app when it did not know them', async () => {
		await signIn(VERIFIED_EMAIL);
		session.organizers = [];
		session.organizersFailed = true;
		await acceptInvite(KEY, [], { api });
		// The read of the account's state, which has its clubs too, in any order.
		expect(calls[0]).toBe(ACCEPT);
		expect(calls.slice(1).sort()).toEqual([
			expect.stringContaining('authenticators'),
			'GET /api/v1/clubs',
			MEMBERSHIPS
		]);
		expect(own(BRACKENMOOR)).toBeDefined();
		expect(session.organizersFailed).toBe(false);
	});

	it('counts a lost answer as joined when the membership is there now', async () => {
		await signIn(VERIFIED_EMAIL);
		loseTheAnswer();
		const joined = await acceptInvite(KEY, [], { api });
		expect(joined.organizer).toBe(BRACKENMOOR);
		expect(calls).toEqual([ACCEPT, MEMBERSHIPS]);
		expect(own(BRACKENMOOR)).toBeDefined();
	});

	it('counts a 404 as joined when an earlier answer was lost', async () => {
		await signIn(VERIFIED_EMAIL);
		expect(mockStore.acceptInvite(VERIFIED_EMAIL, KEY).ok).toBe(true);
		const joined = await acceptInvite(KEY, [], { api, retry: true });
		expect(joined.organizer).toBe(BRACKENMOOR);
	});

	it('passes a 404 on when no membership is new', async () => {
		await signIn(TWO_FACTOR_EMAIL);
		await expect(acceptInvite(KEY, [], { api, retry: true })).rejects.toMatchObject({
			status: 404
		});
	});

	it('takes a 404 as the refusal it is when no earlier answer was lost', async () => {
		await signIn(CAPTAIN_EMAIL);
		await expect(acceptInvite(KEY, [], { api })).rejects.toMatchObject({ status: 404 });
		expect(calls).toEqual([ACCEPT]);
	});

	it('gives the failed read when a 404 after a lost answer can not be settled', async () => {
		await signIn(VERIFIED_EMAIL);
		expect(mockStore.acceptInvite(VERIFIED_EMAIL, KEY).ok).toBe(true);
		server.use(
			http.get('*/api/v1/organizer/organizers', () => HttpResponse.json({}, { status: 500 }))
		);
		await expect(acceptInvite(KEY, [], { api, retry: true })).rejects.toMatchObject({
			kind: 'server'
		});
	});

	it('gives the first failure when the memberships can not be read either', async () => {
		await signIn(VERIFIED_EMAIL);
		server.use(
			http.post('*/api/v1/organizer/invites/accept', () => HttpResponse.error()),
			http.get('*/api/v1/organizer/organizers', () => HttpResponse.json({}, { status: 500 }))
		);
		await expect(acceptInvite(KEY, [], { api })).rejects.toMatchObject({ kind: 'network' });
		expect(session.organizers).toEqual([]);
		expect(session.organizersFailed).toBe(false);
	});

	it('reads the memberships again on a 409 already_member, and not on a 429', async () => {
		await signIn(VERIFIED_EMAIL);
		const refuse = (status: number, code: string) =>
			server.use(
				http.post(
					'*/api/v1/organizer/invites/accept',
					() => HttpResponse.json({ code, message: 'No.', errors: [] }, { status }),
					{ once: true }
				)
			);
		refuse(429, 'throttled');
		await expect(acceptInvite(KEY, [], { api })).rejects.toMatchObject({ status: 429 });
		expect(calls).toEqual([ACCEPT]);
		refuse(409, 'already_member');
		await expect(acceptInvite(KEY, [], { api })).rejects.toMatchObject({ code: 'already_member' });
		expect(calls).toContain(MEMBERSHIPS);
	});

	it('drops an answer for another account, and never puts the key in an error', async () => {
		await signIn(VERIFIED_EMAIL);
		otherAccountSignsIn();
		const failure = await acceptInvite(KEY, [], { api }).catch((error: unknown) => error);
		expect(failure).toBeInstanceOf(AccountChanged);
		expect(session.organizers).toBeNull();
		await signIn(TWO_FACTOR_EMAIL);
		const refused = await acceptInvite(KEY, [], { api }).catch((error: unknown) => error);
		expect(`${refused} ${JSON.stringify(refused)} ${(refused as Error).stack}`).not.toContain(KEY);
	});
});
