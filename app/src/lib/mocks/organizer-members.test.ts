/**
 * The mock of an organizer's name, members and invites (frontend#517, backend ADR 0054 and 0057),
 * through the real client: `update_organizer`, `list_organizer_members`, `invite_organizer_member`,
 * `change_organizer_member_role`, `remove_organizer_member` and `accept_organizer_invite`. They
 * follow the backend's order: the body's schema (422), two-factor, a recent two-factor step where
 * one is needed, who may act (404), then the rest. Made-up organizers, players and addresses only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	BRACKENMOOR,
	CAPTAIN_EMAIL,
	LARKSPUR,
	MALLOWFEN,
	MANAGER_EMAIL,
	MEMBER_PLAYERS,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	PLAYERS,
	SCORER_EMAIL,
	STEWARD_EMAIL,
	THISTLE_BAY,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { createMockStore, mockStore, ORGANIZER_INVITES_A_DAY } from './store';

useMockApi();
afterEach(() => vi.useRealTimers());

const codeOf = (email: string): string =>
	[...PLAYERS, ...MEMBER_PLAYERS].find((p) => p.accountEmail === email)!.code;
const CAPTAIN = codeOf(CAPTAIN_EMAIL);
const SCORER = codeOf(SCORER_EMAIL);
const SAUL = codeOf('saul@example.com');
const OREN = 'oren@example.com';
const INVITE_SENT = 'If the address can be invited, an invite email is on its way.';
const LAST_ADMIN = 'An organizer must keep at least one admin with two-factor authentication.';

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
const captain = () => signedIn(CAPTAIN_EMAIL);

type Role = 'admin' | 'match_manager';
const at = (code: string) => ({ params: { path: { code } } });
const rename = (api: Api, name: string, code: string = MALLOWFEN) =>
	api.open.PATCH('/api/v1/organizer/organizers/{code}', { ...at(code), body: { name } });
const members = (api: Api, code: string = MALLOWFEN) =>
	api.open.GET('/api/v1/organizer/organizers/{code}/members', at(code));
const invite = (api: Api, email: string, role: Role = 'match_manager', code: string = MALLOWFEN) =>
	api.open.POST('/api/v1/organizer/organizers/{code}/invites', {
		...at(code),
		body: { email, role }
	});
const setRole = (api: Api, player: string, role: Role, code: string = MALLOWFEN) =>
	api.open.PATCH('/api/v1/organizer/organizers/{code}/members/{player}', {
		params: { path: { code, player } },
		body: { role }
	});
const remove = (api: Api, player: string, code: string = MALLOWFEN) =>
	api.open.DELETE('/api/v1/organizer/organizers/{code}/members/{player}', {
		params: { path: { code, player } }
	});
const accept = (api: Api, key: string) =>
	api.open.POST('/api/v1/organizer/invites/accept', { body: { key } });
const mine = async (api: Api) =>
	(await api.open.GET('/api/v1/organizer/organizers')).data?.map((m) => `${m.organizer} ${m.role}`);
const lastInvite = () =>
	mockStore.state.outbox.filter((mail) => mail.kind === 'organizer_invite').at(-1);
const roleOf = async (api: Api, player: string) =>
	(await members(api)).data?.find((row) => row.player === player)?.role;

describe('a rename', () => {
	it('answers the membership with the trimmed name, and every member sees it', async () => {
		const api = await captain();
		const result = await rename(api, '  Mallowfen Open Play ');
		expect(result.response.status).toBe(200);
		expect(result.data).toMatchObject({
			organizer: MALLOWFEN,
			name: 'Mallowfen Open Play',
			role: 'admin'
		});
		const other = await signedIn(SCORER_EMAIL);
		const list = (await other.open.GET('/api/v1/organizer/organizers')).data ?? [];
		expect(list.find((m) => m.organizer === MALLOWFEN)?.name).toBe('Mallowfen Open Play');
	});

	it('needs no recent two-factor step, and takes the same name again', async () => {
		const api = await captain();
		mockStore.ageSteps();
		expect((await rename(api, 'Mallowfen Paddle Crew')).response.status).toBe(200);
	});

	it('is a 409 name_locked for a verified organizer, for its admin only', async () => {
		const result = await rename(await captain(), 'Other', BRACKENMOOR);
		expect(result.response.status).toBe(409);
		expect(result.error).toMatchObject({
			code: 'name_locked',
			message: 'A verified organizer cannot be renamed here. Ask a moderator to unverify it first.'
		});
		mockStore.turnOnTwoFactor(SCORER_EMAIL);
		const scorer = await signedIn(SCORER_EMAIL);
		expect((await rename(scorer, 'Other', BRACKENMOOR)).response.status).toBe(404);
	});

	it('is a 422 on the name first, then mfa_required, then the 404', async () => {
		const noFactor = await signedIn(ORGANIZER_EMAIL);
		for (const name of ['', '   ', 'x'.repeat(201)]) {
			const result = await rename(noFactor, name, 'G-ZZZZ-0000');
			expect(result.response.status).toBe(422);
			expect(result.error).toMatchObject({ errors: [{ field: 'body.name' }] });
		}
		expect((await rename(noFactor, 'Other', 'G-ZZZZ-0000')).error).toMatchObject({
			code: 'mfa_required'
		});
		const stranger = await signedIn(TWO_FACTOR_EMAIL);
		expect((await rename(stranger, 'Other')).response.status).toBe(404);
	});
});

describe('the members', () => {
	it('are admins first, then by OPEN Code, those with no player last', async () => {
		const rows = (await members(await captain())).data ?? [];
		expect(rows[0]).toEqual({
			player: CAPTAIN,
			display_name: 'Marit Holloway',
			role: 'admin',
			you: true
		});
		const managers = rows.filter((row) => row.role === 'match_manager');
		expect(rows).toEqual([...rows.filter((row) => row.role === 'admin'), ...managers]);
		const codes = managers.map((row) => row.player);
		expect(codes.at(-1)).toBeNull();
		expect(codes.slice(0, -1)).toEqual((codes.slice(0, -1) as string[]).toSorted());
		expect(rows.filter((row) => row.you)).toHaveLength(1);
	});

	it('have no name for an inactive account, and no name or code with no player', async () => {
		const rows = (await members(await captain())).data ?? [];
		expect(rows).toContainEqual({
			player: SAUL,
			display_name: null,
			role: 'match_manager',
			you: false
		});
		expect(rows).toContainEqual({
			player: null,
			display_name: null,
			role: 'match_manager',
			you: false
		});
		expect(JSON.stringify(rows)).not.toContain('@');
	});

	it('are for an admin with two-factor only', async () => {
		expect((await members(cookieJarApi())).response.status).toBe(401);
		const noFactor = await signedIn(ORGANIZER_EMAIL);
		expect((await members(noFactor, LARKSPUR)).error).toMatchObject({ code: 'mfa_required' });
		const manager = await signedIn(MANAGER_EMAIL);
		expect((await members(manager, LARKSPUR)).response.status).toBe(404);
		expect((await members(manager, THISTLE_BAY)).response.status).toBe(200);
		expect((await members(manager, MALLOWFEN)).response.status).toBe(404);
	});
});

describe('an invite', () => {
	it('is one 202 for a new address, an account, a member and an earlier invite', async () => {
		const api = await captain();
		const addresses = ['new@example.com', OREN, SCORER_EMAIL, OREN];
		for (const address of addresses) {
			const result = await invite(api, address);
			expect(result.response.status).toBe(202);
			expect(result.data).toEqual({ message: INVITE_SENT });
		}
		const sent = mockStore.state.outbox.filter((mail) => mail.kind === 'organizer_invite');
		expect(sent.map((mail) => mail.to)).toEqual(['new@example.com', OREN, OREN]);
		for (const { key } of sent) expect(key).toMatch(/^[\w-]{43}$/);
		expect(new Set(sent.map((mail) => mail.key)).size).toBe(3);
	});

	it('replaces the earlier one to the same address, whatever its case', async () => {
		const api = await captain();
		await invite(api, OREN);
		const first = lastInvite()!.key!;
		await invite(api, ' OREN@Example.com ', 'admin');
		const second = lastInvite()!.key!;
		const oren = await signedIn(OREN);
		expect((await accept(oren, first)).response.status).toBe(404);
		expect((await accept(oren, second)).data).toMatchObject({ role: 'admin' });
	});

	it('is a 422 for a bad address or role, before two-factor', async () => {
		const api = await signedIn(ORGANIZER_EMAIL);
		for (const address of ['', 'nobody', 'a@b']) {
			const result = await invite(api, address);
			expect(result.response.status).toBe(422);
			expect(result.error).toMatchObject({
				errors: [
					{ field: 'body.email', code: 'invalid_email', message: 'Enter a valid email address.' }
				]
			});
		}
		const role = await invite(api, OREN, 'owner' as Role);
		expect(role.error).toMatchObject({ errors: [{ field: 'body.role', code: 'invalid_choice' }] });
		expect((await invite(api, OREN)).error).toMatchObject({ code: 'mfa_required' });
	});

	it('needs a recent two-factor step, then an admin', async () => {
		const api = await captain();
		mockStore.ageSteps();
		const old = await invite(api, OREN, 'match_manager', 'G-ZZZZ-0000');
		expect(old.response.status).toBe(403);
		expect(old.error).toMatchObject({ code: 'reauthentication_required' });
		const manager = await signedIn(MANAGER_EMAIL);
		expect((await invite(manager, OREN, 'admin', LARKSPUR)).response.status).toBe(404);
	});

	it('is a 409 open_invites_limit for a new address, member or not, at the limit', async () => {
		const api = await captain();
		await invite(api, OREN);
		const open = mockStore.state.organizerInvites!;
		for (let i = open.filter((row) => row.organizer === MALLOWFEN).length; i < 50; i += 1) {
			open.push({ ...open.at(-1)!, email: `guest${i}@example.com`, key: `k${i}` });
		}
		for (const address of ['late@example.com', SCORER_EMAIL]) {
			const result = await invite(api, address);
			expect(result.response.status).toBe(409);
			expect(result.error).toMatchObject({
				code: 'open_invites_limit',
				message: 'This organizer has too many open invites. Wait until some are accepted or expire.'
			});
		}
		expect((await invite(api, OREN)).response.status).toBe(202);
	});

	it('is a 429 with a Retry-After past the limit of a day, before the body is read', async () => {
		const api = await captain();
		for (let i = 0; i < ORGANIZER_INVITES_A_DAY; i += 1) await invite(api, '');
		const result = await invite(api, '');
		expect(result.response.status).toBe(429);
		expect(result.response.headers.get('Retry-After')).toBe('86400');
	});
});

describe('a role change', () => {
	it('answers the changed row, both ways', async () => {
		const api = await captain();
		const up = await setRole(api, SCORER, 'admin');
		expect(up.response.status).toBe(200);
		expect(up.data).toMatchObject({ player: SCORER, role: 'admin', you: false });
		expect(await roleOf(api, SCORER)).toBe('admin');
		expect((await setRole(api, SCORER, 'match_manager')).data?.role).toBe('match_manager');
	});

	it('is a 409 last_admin while no other admin with two-factor would stay', async () => {
		const api = await captain();
		await setRole(api, SCORER, 'admin');
		const refused = await setRole(api, CAPTAIN, 'match_manager');
		expect(refused.response.status).toBe(409);
		expect(refused.error).toMatchObject({ code: 'last_admin', message: LAST_ADMIN });
		mockStore.turnOnTwoFactor(SCORER_EMAIL);
		const done = await setRole(api, CAPTAIN, 'match_manager');
		expect(done.data).toMatchObject({ player: CAPTAIN, role: 'match_manager', you: true });
		expect((await members(api)).response.status).toBe(404);
	});

	it('is a 409 admin_account_refused for an inactive account', async () => {
		const result = await setRole(await captain(), SAUL, 'admin');
		expect(result.response.status).toBe(409);
		expect(result.error).toMatchObject({
			code: 'admin_account_refused',
			message: 'An admin needs an active account with a verified email address.'
		});
	});

	it('checks the role, two-factor, the recent step, then who and whom', async () => {
		const noFactor = await signedIn(ORGANIZER_EMAIL);
		expect((await setRole(noFactor, SCORER, 'owner' as Role)).error).toMatchObject({
			errors: [{ field: 'body.role' }]
		});
		expect((await setRole(noFactor, SCORER, 'admin')).error).toMatchObject({
			code: 'mfa_required'
		});
		const api = await captain();
		expect((await setRole(api, codeOf(OREN), 'admin')).response.status).toBe(404);
		mockStore.ageSteps();
		expect((await setRole(api, codeOf(OREN), 'admin')).error).toMatchObject({
			code: 'reauthentication_required'
		});
	});
});

describe('a removal', () => {
	it('takes the member out', async () => {
		const api = await captain();
		expect((await remove(api, SCORER)).response.status).toBe(204);
		expect(await roleOf(api, SCORER)).toBeUndefined();
		expect((await remove(api, SCORER)).response.status).toBe(404);
		expect(await mine(await signedIn(SCORER_EMAIL))).toEqual([`${BRACKENMOOR} match_manager`]);
	});

	it('is a 409 last_admin for the last admin with two-factor', async () => {
		const result = await remove(await captain(), CAPTAIN);
		expect(result.response.status).toBe(409);
		expect(result.error).toMatchObject({ code: 'last_admin' });
	});

	it('needs two-factor and a recent step', async () => {
		const noFactor = await signedIn(ORGANIZER_EMAIL);
		expect((await remove(noFactor, SCORER)).error).toMatchObject({ code: 'mfa_required' });
		const api = await captain();
		mockStore.ageSteps();
		expect((await remove(api, SCORER)).error).toMatchObject({
			code: 'reauthentication_required'
		});
	});
});

describe('accepting', () => {
	it('joins with the role of the invite, with no hold while unverified, once', async () => {
		await invite(await captain(), OREN, 'admin');
		const key = lastInvite()!.key!;
		const oren = await signedIn(OREN);
		const result = await accept(oren, key);
		expect(result.response.status).toBe(200);
		expect(result.data).toEqual({
			organizer: MALLOWFEN,
			name: 'Mallowfen Paddle Crew',
			role: 'admin',
			verified: false,
			verification_requested: false,
			in_trial: false,
			listed: false,
			trial: null
		});
		expect(await mine(oren)).toEqual([`${MALLOWFEN} admin`]);
		expect((await accept(oren, key)).response.status).toBe(404);
		mockStore.turnOnTwoFactor(OREN);
		expect((await members(await signedIn(OREN))).response.status).toBe(200);
	});

	it('of a verified organizer holds the member for a while, with no authority', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T12:00:00Z') });
		await invite(await captain(), OREN, 'admin', BRACKENMOOR);
		const key = lastInvite()!.key!;
		mockStore.turnOnTwoFactor(OREN);
		const oren = await signedIn(OREN);
		const joined = await accept(oren, key);
		expect(joined.data).toMatchObject({ verified: true, role: 'admin' });
		expect(JSON.stringify(joined.data)).not.toMatch(/hold/i);
		const platforms = () =>
			oren.open.GET('/api/v1/organizer/organizers/{code}/partner-applications', at(BRACKENMOOR));
		expect((await members(oren, BRACKENMOOR)).response.status).toBe(404);
		expect((await platforms()).response.status).toBe(404);
		expect(mockStore.managedOrganizer(OREN, BRACKENMOOR)).toBeNull();

		// One on hold does not count as the admin who stays.
		const api = await captain();
		expect((await remove(api, CAPTAIN, BRACKENMOOR)).error).toMatchObject({ code: 'last_admin' });

		vi.setSystemTime(new Date('2026-12-14T12:00:01Z'));
		const later = await signedIn(OREN);
		expect((await members(later, BRACKENMOOR)).response.status).toBe(200);
		expect(mockStore.managedOrganizer(OREN, BRACKENMOOR)).toBe(BRACKENMOOR);
	});

	it('has one invite from the start, for the made-up player with two organizers to join', async () => {
		const player = await signedIn(VERIFIED_EMAIL);
		const result = await accept(player, MOCK_KEYS.organizerInvite);
		expect(result.data).toMatchObject({ organizer: BRACKENMOOR, role: 'match_manager' });
		expect(MOCK_KEYS.organizerInvite).toHaveLength(43);
	});

	it('is a 409 already_member for a member, and uses the invite up', async () => {
		await invite(await captain(), OREN);
		const first = { ...mockStore.state.organizerInvites!.at(-1)! };
		const oren = await signedIn(OREN);
		await accept(oren, first.key);
		mockStore.state.organizerInvites!.push(first);
		const again = await accept(oren, first.key);
		expect(again.response.status).toBe(409);
		expect(again.error).toMatchObject({
			code: 'already_member',
			message: 'You are already a member of this organizer.'
		});
		expect((await accept(oren, first.key)).response.status).toBe(404);
	});

	it('is one 404 for every cause, and the invite stays for the right account', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-13T12:00:00Z') });
		await invite(await captain(), OREN);
		await invite(await captain(), STEWARD_EMAIL, 'match_manager', BRACKENMOOR);
		const [toOren, toSteward] = mockStore.state.organizerInvites!.slice(-2).map((i) => i.key);
		const wrong = await signedIn(VERIFIED_EMAIL);
		const noPlayer = await signedIn(STEWARD_EMAIL);
		const answers = [
			await accept(noPlayer, toSteward),
			await accept(noPlayer, 'unknown'),
			await accept(noPlayer, ''),
			await accept(noPlayer, 'k'.repeat(129))
		];
		await signedIn(VERIFIED_EMAIL);
		answers.push(await accept(wrong, toOren));
		for (const answer of answers) {
			expect(answer.response.status).toBe(404);
			expect(answer.error).toEqual(answers[0].error);
		}
		vi.setSystemTime(new Date('2026-12-20T11:59:59Z'));
		const oren = await signedIn(OREN);
		const invites = structuredClone(mockStore.state.organizerInvites);
		expect((await accept(oren, toOren)).response.status).toBe(200);
		mockStore.state.organizerInvites = invites;
		mockStore.removeMembership(OREN, MALLOWFEN);
		vi.setSystemTime(new Date('2026-12-20T12:00:01Z'));
		expect((await accept(oren, toOren)).response.status).toBe(404);
	});

	it('is a 404 once its sender is no longer an admin, demoted or removed', async () => {
		const api = await captain();
		await setRole(api, SCORER, 'admin');
		mockStore.turnOnTwoFactor(SCORER_EMAIL);
		for (const end of ['demote', 'remove']) {
			mockStore.state.accounts
				.find((a) => a.email === SCORER_EMAIL)!
				.organizers!.find((m) => m.organizer === MALLOWFEN)!.role = 'admin';
			await invite(await signedIn(SCORER_EMAIL), OREN);
			const key = lastInvite()!.key!;
			const admin = await captain();
			if (end === 'demote') await setRole(admin, SCORER, 'match_manager');
			else await remove(admin, SCORER);
			expect((await accept(await signedIn(OREN), key)).response.status).toBe(404);
		}
	});

	it('is a 422 for a body with no key or another field', async () => {
		const api = await signedIn(OREN);
		const empty = await api.open.POST('/api/v1/organizer/invites/accept', { body: {} as never });
		expect(empty.error).toMatchObject({ errors: [{ field: 'body.key', code: 'missing' }] });
		const extra = { key: 'k', email: OREN } as { key: string };
		const more = await api.open.POST('/api/v1/organizer/invites/accept', { body: extra });
		expect(more.error).toMatchObject({ errors: [{ field: 'body.email' }] });
	});
});

describe('the invites of an account that changes', () => {
	it('go with a deleted sender, and stay with one that changed its address', async () => {
		await invite(await captain(), OREN);
		const account = mockStore.accountByEmail(CAPTAIN_EMAIL)!;
		account.pendingEmail = 'captain2@example.com';
		mockStore.state.tokens.push({
			key: 'move',
			kind: 'verify_email',
			email: 'captain2@example.com'
		});
		mockStore.verifyEmail('move');
		const sent = () => mockStore.state.organizerInvites!.filter((i) => i.email === OREN);
		expect(sent().map((i) => i.invitedBy)).toEqual(['captain2@example.com']);
		mockStore.deleteAccount('captain2@example.com');
		expect(sent()).toEqual([]);
	});

	it('stay in a snapshot, and one from before them still loads', () => {
		const store = createMockStore();
		const other = createMockStore();
		expect(other.restore(store.snapshot())).toBe(true);
		expect(other.state.organizerInvites).toEqual(store.state.organizerInvites);
		const old = JSON.parse(store.snapshot());
		delete old.organizerInvites;
		expect(other.restore(JSON.stringify(old))).toBe(true);
		expect(other.acceptInvite(VERIFIED_EMAIL, 'unknown')).toEqual({ ok: false, kind: 'not_found' });
	});
});
