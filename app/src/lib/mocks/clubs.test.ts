/**
 * The mock of club self-service (frontend#518, backend `apps/clubs/club_api.py`), through the real
 * client. Each operation follows the backend's order: the limit of a day, the body's schema (422),
 * two-factor, a recent two-factor step where one is needed, who may act (404), then the rest.
 * Made-up clubs, organizers, players and addresses only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api';
import { parseClubCode } from '../domain';
import {
	BOTH_ROLES_EMAIL,
	BRACKENMOOR,
	CARETAKER_EMAIL,
	CLUB_PLAYERS,
	CLUBS,
	GRANTED_CLUB,
	LARKSPUR,
	MALLOWFEN,
	MANAGER_EMAIL,
	MOCK_KEYS,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	ORGANIZER_EMAIL,
	SALTMARSH,
	SECOND_ADMIN_EMAIL,
	TARNWICK_CLUB,
	TWO_FACTOR_EMAIL,
	UNGRANTED_CLUB,
	UNVERIFIED_EMAIL,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from './fixtures';
import { CLUB_CREATE_LIMIT, CLUB_INVITES_A_DAY, clubsOf } from './clubs';
import { cookieJarApi, useMockApi } from './node';
import { createMockStore, mockStore } from './store';

useMockApi();
afterEach(() => vi.useRealTimers());

const codeOf = (email: string): string => CLUB_PLAYERS.find((p) => p.accountEmail === email)!.code;
const UNKNOWN = 'C-ZZZZ-0000';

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
const warden = () => signedIn(WARDEN_EMAIL);

const at = (code: string) => ({ params: { path: { code } } });
const mine = (api: Api) => api.open.GET('/api/v1/clubs');
const myCodes = async (api: Api) => (await mine(api)).data?.map((c) => c.club);
type Fields = { name: string; city?: string; region?: string };
const create = (api: Api, body: Fields) =>
	// The generated type has the defaults as required. A body may leave them out.
	api.open.POST('/api/v1/clubs', { body: body as Required<Fields> });
const update = (api: Api, body: Partial<Fields>, code: string = TARNWICK_CLUB) =>
	api.open.PATCH('/api/v1/clubs/{code}', { ...at(code), body });
const admins = (api: Api, code: string = TARNWICK_CLUB) =>
	api.open.GET('/api/v1/clubs/{code}/admins', at(code));
const invite = (api: Api, email: string, code: string = TARNWICK_CLUB) =>
	api.open.POST('/api/v1/clubs/{code}/invites', { ...at(code), body: { email } });
const removeAdmin = (api: Api, player: string, code: string = TARNWICK_CLUB) =>
	api.open.DELETE('/api/v1/clubs/{code}/admins/{player}', { params: { path: { code, player } } });
const accept = (api: Api, key: string) =>
	api.open.POST('/api/v1/clubs/invites/accept', { body: { key } });
const grants = (api: Api, code: string = TARNWICK_CLUB) =>
	api.open.GET('/api/v1/clubs/{code}/organizer-grants', at(code));
const grant = (api: Api, organizer: string, code: string = TARNWICK_CLUB) =>
	api.open.POST('/api/v1/clubs/{code}/organizer-grants', { ...at(code), body: { organizer } });
const stop = (api: Api, organizer: string, code: string = GRANTED_CLUB) =>
	api.open.DELETE('/api/v1/clubs/{code}/organizer-grants/{organizer}', {
		params: { path: { code, organizer } }
	});
const lastInvite = () => mockStore.state.outbox.filter((m) => m.kind === 'club_invite').at(-1);

describe('the clubs you are an admin of', () => {
	it('come by OPEN Code with the place, and need no two-factor', async () => {
		const shown = { region: 'North Fen', picture: null, taken_down: false };
		expect((await mine(await warden())).data).toEqual([
			{ club: GRANTED_CLUB, name: 'Juniper Court Club', city: 'Brindlequay', ...shown },
			{ club: TARNWICK_CLUB, name: 'Tarnwick Paddle Club', city: 'Tarnwick', ...shown }
		]);
		expect(await myCodes(await signedIn(SECOND_ADMIN_EMAIL))).toEqual([TARNWICK_CLUB]);
	});

	it('are none for everyone else, an organizer included', async () => {
		expect(await myCodes(await signedIn(ORGANIZER_EMAIL))).toEqual([]);
		expect(await myCodes(await signedIn(VERIFIED_EMAIL))).toEqual([]);
	});

	it('need a signed-in account', async () => {
		mockStore.logout();
		expect((await mine(cookieJarApi())).response.status).toBe(401);
	});
});

describe('a new club', () => {
	it('has trimmed values and its maker as the only admin, with no two-factor', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		const made = await create(api, { name: '  Osier Lane Club ', city: ' Osier ' });
		expect(made.response.status).toBe(201);
		expect(made.data).toMatchObject({ name: 'Osier Lane Club', city: 'Osier', region: '' });
		const code = made.data!.club;
		expect(await myCodes(api)).toEqual([code]);
		expect((await api.open.GET('/api/v1/clubs/{code}', at(code))).data).toEqual({
			...made.data,
			member_count: 0,
			is_member: false
		});
		expect(parseClubCode(code)).toEqual({ ok: true, value: code });
		mockStore.turnOnTwoFactor(VERIFIED_EMAIL);
		const again = await signedIn(VERIFIED_EMAIL);
		expect((await admins(again, code)).data).toEqual([
			expect.objectContaining({ display_name: 'Tamsin Vale', you: true })
		]);
		expect((await grants(again, code)).data).toEqual([]);
	});

	it.each([
		[{ name: '  ' }, 'body.name'],
		[{ name: 'x'.repeat(201) }, 'body.name'],
		[{ name: 'Osier', city: 'x'.repeat(101) }, 'body.city'],
		[{ name: 'Osier', region: 'a\u0007' }, 'body.region']
	])('is a 422 at the field for %o', async (body, field) => {
		const made = await create(await signedIn(VERIFIED_EMAIL), body);
		expect(made.response.status).toBe(422);
		expect(made.error).toMatchObject({ errors: [{ field }] });
	});

	it('is refused for an unverified address, then past the limit', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		for (let i = 0; i < CLUB_CREATE_LIMIT; i++) {
			expect((await create(api, { name: `Osier ${i}` })).response.status).toBe(201);
		}
		const over = await create(api, { name: 'One more' });
		expect(over.response.status).toBe(409);
		expect(over.error).toMatchObject({ code: 'create_limit' });
		mockStore.accountByEmail(VERIFIED_EMAIL)!.verified = false;
		const unverified = await create(api, { name: 'One more' });
		expect(unverified.response.status).toBe(403);
		expect(unverified.error).toMatchObject({
			message: 'Verify your email address before creating a club.'
		});
		expect(mockStore.accountByEmail(UNVERIFIED_EMAIL)?.clubs ?? []).toEqual([]);
	});
});

describe('a change of the profile', () => {
	it('changes only what it names, with no recent two-factor step', async () => {
		const api = await warden();
		mockStore.ageSteps();
		const changed = await update(api, { name: 'Tarnwick Racquets', city: '' });
		expect(changed.data).toEqual({
			club: TARNWICK_CLUB,
			name: 'Tarnwick Racquets',
			city: '',
			region: 'North Fen',
			picture: null,
			taken_down: false
		});
		expect((await mine(api)).data?.[1].name).toBe('Tarnwick Racquets');
	});

	it('locks a name in use with one text, and still takes the place', async () => {
		const api = await warden();
		const refused = await update(api, { name: 'Other', city: 'Elsewhere' }, GRANTED_CLUB);
		expect(refused.response.status).toBe(409);
		expect(refused.error).toMatchObject({
			code: 'name_locked',
			message: "This club's name is in use and cannot be changed here. Ask OPEN staff to rename it."
		});
		const place = await update(
			api,
			{ name: 'Juniper Court Club', city: 'Elsewhere' },
			GRANTED_CLUB
		);
		expect(place.data?.city).toBe('Elsewhere');
	});

	it('is a 422, then mfa_required, then the 404', async () => {
		const noFactor = await signedIn(SECOND_ADMIN_EMAIL);
		expect((await update(noFactor, { name: '' }, UNKNOWN)).response.status).toBe(422);
		expect((await update(noFactor, { name: 'Other' })).error).toMatchObject({
			code: 'mfa_required'
		});
		const stranger = await signedIn(TWO_FACTOR_EMAIL);
		expect((await update(stranger, { name: 'Other' })).response.status).toBe(404);
		expect((await update(stranger, { name: 'Other' }, UNKNOWN)).response.status).toBe(404);
	});
});

describe('the admins', () => {
	it('come by player code with no player last, and never an address', async () => {
		const rows = (await admins(await warden(), GRANTED_CLUB)).data!;
		const withPlayer = [WARDEN_EMAIL, BOTH_ROLES_EMAIL].map(codeOf).sort();
		expect(rows.map((r) => r.player)).toEqual([...withPlayer, null]);
		expect(rows.at(-1)).toEqual({ player: null, display_name: null, you: false });
		expect(rows.filter((r) => r.you).map((r) => r.player)).toEqual([codeOf(WARDEN_EMAIL)]);
		expect(JSON.stringify(rows)).not.toContain('@');
	});

	it('need two-factor before any lookup, then a club admin', async () => {
		const noFactor = await signedIn(SECOND_ADMIN_EMAIL);
		expect((await admins(noFactor)).error).toMatchObject({ code: 'mfa_required' });
		expect((await admins(noFactor, UNKNOWN)).error).toMatchObject({ code: 'mfa_required' });
		expect((await admins(await signedIn(MANAGER_EMAIL))).response.status).toBe(404);
	});

	it('keep one with two-factor, whoever goes', async () => {
		const api = await warden();
		const refused = await removeAdmin(api, codeOf(WARDEN_EMAIL));
		expect(refused.response.status).toBe(409);
		expect(refused.error).toMatchObject({ code: 'last_admin' });
		expect((await removeAdmin(api, codeOf(SECOND_ADMIN_EMAIL))).response.status).toBe(204);
		expect((await removeAdmin(api, codeOf(SECOND_ADMIN_EMAIL))).response.status).toBe(404);
	});

	it('can leave, and the invites they sent stop working', async () => {
		const api = await warden();
		await invite(api, VERIFIED_EMAIL, GRANTED_CLUB);
		const key = lastInvite()!.key!;
		expect((await removeAdmin(api, codeOf(WARDEN_EMAIL), GRANTED_CLUB)).response.status).toBe(204);
		expect(await myCodes(api)).toEqual([TARNWICK_CLUB]);
		expect((await admins(api, GRANTED_CLUB)).response.status).toBe(404);
		expect((await accept(await signedIn(VERIFIED_EMAIL), key)).response.status).toBe(404);
	});

	it('are removed only after a recent two-factor step', async () => {
		const api = await warden();
		mockStore.ageSteps();
		expect((await removeAdmin(api, 'P-0000-0000', UNKNOWN)).error).toMatchObject({
			code: 'reauthentication_required'
		});
	});
});

describe('an invite', () => {
	it('answers the same for a new address, an invited one and an admin', async () => {
		const api = await warden();
		const answers = [];
		for (const email of ['new@example.com', 'new@example.com', SECOND_ADMIN_EMAIL]) {
			const { response, data } = await invite(api, email);
			answers.push([response.status, data?.message]);
		}
		const sent = 'If the address can be invited, an invite email is on its way.';
		expect(answers).toEqual([
			[202, sent],
			[202, sent],
			[202, sent]
		]);
		expect(mockStore.state.outbox.filter((m) => m.kind === 'club_invite')).toHaveLength(2);
	});

	it('counts each request first, then reads the body, two-factor, the step and the club', async () => {
		const api = await signedIn(SECOND_ADMIN_EMAIL);
		expect((await invite(api, 'not an address')).response.status).toBe(422);
		expect((await invite(api, 'new@example.com')).error).toMatchObject({ code: 'mfa_required' });
		const admin = await warden();
		expect((await invite(admin, 'new@example.com', UNKNOWN)).response.status).toBe(404);
		mockStore.ageSteps();
		expect((await invite(admin, 'new@example.com', UNKNOWN)).error).toMatchObject({
			code: 'reauthentication_required'
		});
		for (let i = 2; i < CLUB_INVITES_A_DAY; i++) await invite(admin, 'not an address');
		const over = await invite(admin, 'not an address');
		expect(over.response.status).toBe(429);
		expect(over.response.headers.get('Retry-After')).toBeTruthy();
	});

	it('is a 409 for a new address at the open invites limit', async () => {
		const api = await warden();
		mockStore.state.clubInvites = Array.from({ length: 50 }, (_, i) => ({
			club: TARNWICK_CLUB,
			email: `open${i}@example.com`,
			key: `key-${i}`,
			invitedBy: WARDEN_EMAIL,
			expiresAt: new Date(Date.now() + 60_000).toISOString()
		}));
		expect((await invite(api, 'new@example.com')).error).toMatchObject({
			code: 'open_invites_limit'
		});
		expect((await invite(api, 'open3@example.com')).response.status).toBe(202);
	});

	it('makes its address an admin, once', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		const joined = await accept(api, MOCK_KEYS.clubInvite);
		expect(joined.response.status).toBe(200);
		expect(joined.data).toMatchObject({ club: TARNWICK_CLUB, name: 'Tarnwick Paddle Club' });
		expect(await myCodes(api)).toEqual([TARNWICK_CLUB]);
		expect((await accept(api, MOCK_KEYS.clubInvite)).response.status).toBe(404);
	});

	it('is one 404 for another address, no player, an old key and a sender who left', async () => {
		const refused: unknown[] = [];
		const tryIt = async (api: Api, key: string) => {
			const { response, error } = await accept(api, key);
			refused.push([response.status, error?.code]);
		};
		await tryIt(await signedIn(ORGANIZER_EMAIL), MOCK_KEYS.clubInvite);
		await invite(await warden(), TWO_FACTOR_EMAIL);
		await tryIt(await signedIn(TWO_FACTOR_EMAIL), lastInvite()!.key!);
		mockStore.removeClubAdmin(WARDEN_EMAIL, TARNWICK_CLUB);
		await tryIt(await signedIn(VERIFIED_EMAIL), MOCK_KEYS.clubInvite);
		mockStore.reset();
		const api = await signedIn(VERIFIED_EMAIL);
		await tryIt(api, 'unknown');
		vi.useFakeTimers({ now: Date.now() + 8 * 24 * 60 * 60 * 1000, toFake: ['Date'] });
		await tryIt(api, MOCK_KEYS.clubInvite);
		expect(refused).toEqual(Array(5).fill([404, 'not_found']));
	});

	it('is used up by someone who is an admin already', async () => {
		const account = mockStore.accountByEmail(VERIFIED_EMAIL)!;
		account.clubs = [TARNWICK_CLUB];
		const api = await signedIn(VERIFIED_EMAIL);
		const again = await accept(api, MOCK_KEYS.clubInvite);
		expect(again.response.status).toBe(409);
		expect(again.error).toMatchObject({ code: 'already_admin' });
		expect((await accept(api, MOCK_KEYS.clubInvite)).response.status).toBe(404);
	});
});

describe('the organizers a club allows', () => {
	it('come by OPEN Code and date, never a name', async () => {
		expect((await grants(await warden(), GRANTED_CLUB)).data).toEqual([
			{ organizer: LARKSPUR, created_at: '2026-09-01T12:00:00Z' }
		]);
	});

	it('take one by its code in any case, verified or not, and once', async () => {
		const api = await warden();
		const made = await grant(api, ` ${MALLOWFEN.toLowerCase()} `);
		expect(made.response.status).toBe(201);
		expect(made.data?.organizer).toBe(MALLOWFEN);
		const again = await grant(api, MALLOWFEN.replaceAll('-', ''));
		expect(again.error).toMatchObject({ code: 'already_granted' });
		expect((await grants(api)).data?.map((g) => g.organizer)).toEqual([MALLOWFEN]);
	});

	it('answer the same 404 for an unknown organizer and an unknown club', async () => {
		const api = await warden();
		const one = await grant(api, 'G-ZZZZ-0000');
		const other = await grant(api, LARKSPUR, UNKNOWN);
		expect([one.response.status, other.response.status]).toEqual([404, 404]);
		expect(one.error?.message).toBe(other.error?.message);
		mockStore.ageSteps();
		expect((await grant(api, LARKSPUR, UNKNOWN)).error).toMatchObject({
			code: 'reauthentication_required'
		});
	});

	it('decide what the organizer can pick for an Event, and at once', async () => {
		const api = await signedIn(BOTH_ROLES_EMAIL);
		const picker = async () =>
			(
				await api.open.GET('/api/v1/organizer/organizers/{code}/club-grants', at(SALTMARSH))
			).data?.map((c) => c.club);
		const event = () =>
			api.open.POST('/api/v1/organizer/events', {
				body: {
					organizer: SALTMARSH,
					name: 'Saltmarsh Spring Social',
					kind: 'league',
					start_date: '2027-03-01',
					end_date: '2027-03-02',
					club: GRANTED_CLUB
				}
			});
		expect(await picker()).toEqual([]);
		expect((await event()).response.status).toBe(422);
		await grant(api, SALTMARSH, GRANTED_CLUB);
		expect(await picker()).toEqual([GRANTED_CLUB]);
		expect((await event()).response.status).toBe(201);
		expect((await stop(api, SALTMARSH)).response.status).toBe(204);
		expect((await stop(api, SALTMARSH)).response.status).toBe(404);
		expect(await picker()).toEqual([]);
		expect((await event()).response.status).toBe(422);
	});

	it('stop only after a recent two-factor step, by an admin of the club', async () => {
		const api = await signedIn(TWO_FACTOR_EMAIL);
		expect((await stop(api, LARKSPUR)).response.status).toBe(404);
		mockStore.ageSteps();
		expect((await stop(api, LARKSPUR)).error).toMatchObject({ code: 'reauthentication_required' });
	});

	it('can name a club made here on an Event and its matches', async () => {
		const api = await signedIn(BOTH_ROLES_EMAIL);
		const made = await create(api, { name: 'Osier Lane Club' });
		const club = made.data!.club;
		await grant(api, SALTMARSH, club);
		const event = await api.open.POST('/api/v1/organizer/events', {
			body: {
				organizer: SALTMARSH,
				name: 'Osier Social',
				kind: 'league',
				start_date: '2027-03-01',
				end_date: '2027-03-02',
				club
			}
		});
		expect(event.data?.club).toBe(club);
		expect((await update(api, { name: 'Renamed' }, club)).error).toMatchObject({
			code: 'name_locked'
		});
	});
});

describe('a club that moderators took down', () => {
	const takeDown = (code: string) => {
		clubsOf(mockStore).find((club) => club.code === code)!.takenDown = true;
	};
	const read = (api: Api, code: string = TARNWICK_CLUB) =>
		api.open.GET('/api/v1/clubs/{code}', at(code));

	it('is a 404 for everyone but its admins, with two-factor or without', async () => {
		takeDown(TARNWICK_CLUB);
		const stranger = await read(await signedIn(VERIFIED_EMAIL));
		expect(stranger.response.status).toBe(404);
		expect(stranger.error).toEqual((await read(await signedIn(VERIFIED_EMAIL), UNKNOWN)).error);
		for (const email of [WARDEN_EMAIL, SECOND_ADMIN_EMAIL]) {
			const api = await signedIn(email);
			expect((await read(api)).data).toMatchObject({ club: TARNWICK_CLUB, taken_down: true });
			expect((await mine(api)).data?.at(-1)).toMatchObject({ taken_down: true });
		}
	});

	it('takes no change, invite or organizer, and says so to its admins only', async () => {
		takeDown(TARNWICK_CLUB);
		const api = await warden();
		for (const refused of [
			await update(api, { city: 'Elsewhere' }),
			await invite(api, 'new@example.com'),
			await grant(api, LARKSPUR)
		]) {
			expect(refused.response.status).toBe(409);
			expect(refused.error).toMatchObject({
				code: 'club_taken_down',
				message: 'OPEN moderators took this club down, so it cannot be changed.'
			});
		}
		expect((await admins(api)).response.status).toBe(200);
		const stranger = await signedIn(TWO_FACTOR_EMAIL);
		expect((await update(stranger, { city: 'Elsewhere' })).response.status).toBe(404);
	});

	it('takes nobody in with an invite', async () => {
		takeDown(TARNWICK_CLUB);
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await accept(api, MOCK_KEYS.clubInvite)).response.status).toBe(404);
	});
});

it('has fixture clubs with codes that read as club codes', () => {
	for (const { code } of CLUBS) expect(parseClubCode(code)).toEqual({ ok: true, value: code });
});

describe('the state', () => {
	it('survives a reload, and a change of login address', async () => {
		const api = await warden();
		await invite(api, 'new@example.com');
		const copy = createMockStore();
		expect(copy.restore(mockStore.snapshot())).toBe(true);
		expect(copy.state.clubInvites).toEqual(mockStore.state.clubInvites);
		expect(copy.accountByEmail(WARDEN_EMAIL)?.clubs).toEqual([GRANTED_CLUB, TARNWICK_CLUB]);
	});

	it('leaves the clubs nobody manages here with no admin', () => {
		const managed = mockStore.state.accounts.flatMap((a) => a.clubs ?? []);
		expect(managed).not.toContain(UNGRANTED_CLUB);
		expect(mockStore.accountByEmail(CARETAKER_EMAIL)?.clubs).toEqual([GRANTED_CLUB]);
		expect(mockStore.accountByEmail(BOTH_ROLES_EMAIL)?.organizers?.map((m) => m.organizer)).toEqual(
			[SALTMARSH]
		);
		expect(BRACKENMOOR).not.toBe(SALTMARSH);
	});
});
