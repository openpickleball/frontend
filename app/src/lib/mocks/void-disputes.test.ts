/**
 * The mock of disputing an organizer's void and settling that dispute (plan `void-disputes`),
 * through the real client. The rules are the backend's (ADR 0131, `apps/matches/workflow.py`):
 * a player disputes a void once within 30 days, the match stays voided, and a member who did not
 * play keeps the void, restores the match or corrects it as a new match. Made-up players only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toAppError, type Api } from '../api';
import { buildCode } from '../domain/codes';
import {
	COUNTED_EVENT_MATCH,
	MANAGER_EMAIL,
	ORGANIZER_EMAIL,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from './fixtures';
import {
	DISPUTED,
	DURING,
	adminWithTwoFactor,
	codeOf,
	leagueMatch,
	newMatch,
	signedIn,
	tamsinAsMember,
	type NewMatch
} from './event-matches-testing';
import { useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

useMockApi();

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
});
afterEach(() => {
	vi.useRealTimers();
});

/** Rosa and Tamsin beat Idris and Kit, under the league. The organizer voids it in these tests. */
const CODE = buildCode('match', COUNTED_EVENT_MATCH);
const UNTIL = '2027-01-11';
const path = (code: string) => ({ params: { path: { code } } });

const voidMatch = (api: Api, code = CODE) =>
	api.open.POST('/api/v1/organizer/matches/{code}/void', {
		...path(code),
		body: { reason: 'It was a practice game.' }
	});
const dispute = (api: Api, code = CODE) =>
	api.open.POST('/api/v1/matches/{code}/void-dispute', path(code));
const withdraw = (api: Api, code = CODE) =>
	api.open.POST('/api/v1/matches/{code}/void-dispute/withdraw', path(code));
const resolve = (api: Api, outcome: unknown, reason: unknown = 'Checked the sheet.', code = CODE) =>
	api.open.POST('/api/v1/matches/{code}/void-dispute/resolve', {
		...path(code),
		body: { outcome: outcome as 'upheld', reason: reason as string }
	});
const correct = (api: Api, body: Partial<NewMatch> & { reason?: string } = {}, code = CODE) =>
	api.open.POST('/api/v1/matches/{code}/void-dispute/correction', {
		...path(code),
		body: { ...newMatch(), reason: 'The sheet shows other scores.', ...body }
	});
const read = (api: Api, code = CODE) => api.open.GET('/api/v1/matches/{code}', path(code));
const mine = (api: Api, query = {}) =>
	api.open.GET('/api/v1/me/matches/void-disputes', { params: { query } });
const toSettle = (api: Api, query = {}) =>
	api.open.GET('/api/v1/me/matches/organizer-void-disputes', { params: { query } });

const stored = (code = CODE): MockMatch => mockStore.matchByCode(code)!;
const codes = (answer: Awaited<ReturnType<typeof mine>>) => answer.data!.items.map((m) => m.code);
const noticesOf = (email: string) =>
	(mockStore.state.notifications ?? [])
		.filter((n) => n.email === email && n.handle.startsWith('mock-notice-new'))
		.map((n) => [n.kind, n.match]);

/** The match voided by its organizer's admin, who has two-factor and plays in no match. */
async function voided(code = CODE): Promise<void> {
	expect((await voidMatch(await signedIn(adminWithTwoFactor()), code)).response.status).toBe(200);
}

/** The same, and Tamsin disputed the void. */
async function disputedByTamsin(): Promise<void> {
	await voided();
	expect((await dispute(await signedIn(VERIFIED_EMAIL))).response.status).toBe(200);
}

/** Another player of the match has a dispute of the void too. */
function alsoDisputedBy(key: string, outcome: 'withdrawn' | null = null): void {
	(stored().voidDisputes ??= []).push({
		player: codeOf(key),
		openedAt: new Date().toISOString(),
		outcome
	});
}

describe('void_dispute on a match', () => {
	it("offers a player the dispute of the organizer's void for 30 days, by UTC day", async () => {
		await voided();
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await read(api)).data).toMatchObject({
			status: 'voided',
			void_dispute: {
				open: false,
				ends_on: null,
				can_dispute_until: UNTIL,
				my_dispute: 'none',
				outcome: null
			}
		});
		vi.setSystemTime(new Date('2027-01-11T23:59:00Z'));
		expect((await read(api)).data!.void_dispute!.can_dispute_until).toBe(UNTIL);
		vi.setSystemTime(new Date('2027-01-12T00:01:00Z'));
		expect((await read(api)).data!.void_dispute!.can_dispute_until).toBeNull();
		expect((await dispute(api)).response.status).toBe(409);
	});

	it('is null for a match nothing voided, and for any other void', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await read(api)).data!.void_dispute).toBeNull();
		// The seeded voided match has no Event.
		const other = buildCode('match', 'B8TS4PCX1JW');
		expect((await read(api, other)).data).toMatchObject({ status: 'voided', void_dispute: null });
		expect((await dispute(api, other)).response.status).toBe(409);
	});

	it('is null when the void settled an ordinary dispute, and for a corrected match', async () => {
		await voided(DISPUTED);
		const admin = await signedIn(adminWithTwoFactor());
		await admin.open.POST('/api/v1/organizer/matches/{code}/correction', {
			...path(CODE),
			body: { ...newMatch(), reason: 'The sheet says so.' }
		});
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await read(api, DISPUTED)).data!.void_dispute).toBeNull();
		expect((await read(api)).data).toMatchObject({ status: 'voided', void_dispute: null });
	});

	it('is null for a member who cannot settle it, and has no date for one who can', async () => {
		await disputedByTamsin();
		expect(mockStore.matchOut(stored(), MANAGER_EMAIL).void_dispute).toBeNull();
		expect(mockStore.matchOut(stored(), ORGANIZER_EMAIL).void_dispute).toEqual({
			open: true,
			ends_on: UNTIL,
			can_dispute_until: null,
			my_dispute: 'none',
			outcome: null
		});
	});
});

describe('dispute_match_void', () => {
	it('opens a dispute and leaves the match voided', async () => {
		await voided();
		const answer = await dispute(await signedIn(VERIFIED_EMAIL));
		expect(answer.response.status).toBe(200);
		expect(answer.data).toMatchObject({
			status: 'voided',
			viewer_state: 'voided',
			void_dispute: { open: true, ends_on: UNTIL, can_dispute_until: null, my_dispute: 'open' }
		});
	});

	it('changes nothing when repeated, also after a withdrawal', async () => {
		await disputedByTamsin();
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await dispute(api)).data!.void_dispute!.my_dispute).toBe('open');
		await withdraw(api);
		const again = await dispute(api);
		expect(again.response.status).toBe(200);
		expect(again.data!.void_dispute).toMatchObject({ open: false, my_dispute: 'withdrawn' });
		expect(stored().voidDisputes).toHaveLength(1);
	});

	it("lets a player join an open case, whose end date stays the first dispute's", async () => {
		await voided();
		alsoDisputedBy('kit');
		vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await read(api)).data!.void_dispute).toMatchObject({
			open: true,
			my_dispute: 'none',
			can_dispute_until: UNTIL
		});
		expect((await dispute(api)).data!.void_dispute).toMatchObject({
			ends_on: UNTIL,
			my_dispute: 'open'
		});
	});

	it('is a 404 for an account that did not play, and a 409 once a dispute was settled', async () => {
		await voided();
		expect((await dispute(await signedIn(adminWithTwoFactor()))).response.status).toBe(404);
		alsoDisputedBy('kit');
		await resolve(await signedIn(adminWithTwoFactor()), 'upheld');
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await dispute(api)).response.status).toBe(409);
		expect((await read(api)).data!.void_dispute).toMatchObject({
			my_dispute: 'none',
			can_dispute_until: null,
			outcome: 'upheld'
		});
	});

	it('tells the members who may settle it and the players who have not disputed, once', async () => {
		await voided();
		const before = noticesOf(VERIFIED_EMAIL).length;
		await dispute(await signedIn(VERIFIED_EMAIL));
		const kind = [['match_void_disputed', CODE]];
		expect(noticesOf(ORGANIZER_EMAIL)).toEqual(kind);
		expect(noticesOf(MANAGER_EMAIL)).toEqual([]);
		expect(noticesOf(VERIFIED_EMAIL)).toHaveLength(before);
		const rosa = mockStore.playerByCode(codeOf('rosa'))!.accountEmail!;
		expect(noticesOf(rosa)).toContainEqual(kind[0]);
		await dispute(await signedIn(rosa));
		expect(noticesOf(ORGANIZER_EMAIL)).toEqual(kind);
	});
});

describe('withdraw_void_dispute', () => {
	it("closes the player's own dispute for good, and a repeat changes nothing", async () => {
		await disputedByTamsin();
		const api = await signedIn(VERIFIED_EMAIL);
		const closed = {
			open: false,
			ends_on: null,
			can_dispute_until: null,
			my_dispute: 'withdrawn',
			outcome: null
		};
		expect((await withdraw(api)).data).toMatchObject({ status: 'voided', void_dispute: closed });
		expect((await withdraw(api)).data!.void_dispute).toEqual(closed);
	});

	it("leaves another player's dispute open", async () => {
		await disputedByTamsin();
		alsoDisputedBy('kit');
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await withdraw(api)).data!.void_dispute).toMatchObject({
			open: true,
			my_dispute: 'withdrawn'
		});
	});

	it('is a 409 with no dispute of theirs or a settled one, and a 404 for anyone else', async () => {
		await voided();
		expect((await withdraw(await signedIn(VERIFIED_EMAIL))).response.status).toBe(409);
		await dispute(await signedIn(VERIFIED_EMAIL));
		const admin = await signedIn(adminWithTwoFactor());
		expect((await withdraw(admin)).response.status).toBe(404);
		await resolve(admin, 'upheld');
		expect((await withdraw(await signedIn(VERIFIED_EMAIL))).response.status).toBe(409);
	});
});

describe('the two lists', () => {
	it('lists an open dispute for the players, also one who withdrew, until it ends', async () => {
		await voided();
		expect((await mine(await signedIn(VERIFIED_EMAIL))).data).toEqual({ items: [], count: 0 });
		await dispute(await signedIn(VERIFIED_EMAIL));
		alsoDisputedBy('kit');
		const api = await signedIn(VERIFIED_EMAIL);
		await withdraw(api);
		expect(codes(await mine(api))).toEqual([CODE]);
		expect((await mine(api, { limit: 1, offset: 1 })).data).toEqual({ items: [], count: 1 });
		await resolve(await signedIn(adminWithTwoFactor()), 'upheld');
		expect(codes(await mine(await signedIn(VERIFIED_EMAIL)))).toEqual([]);
	});

	it('lists it for a member who may settle it only', async () => {
		await disputedByTamsin();
		expect(codes(await toSettle(await signedIn(adminWithTwoFactor())))).toEqual([CODE]);
		// In its trial, and a member who plays in the match.
		expect(codes(await toSettle(await signedIn(MANAGER_EMAIL)))).toEqual([]);
		expect(codes(await toSettle(await signedIn(tamsinAsMember())))).toEqual([]);
	});

	it('leaves out a match recorded during the trial', async () => {
		await disputedByTamsin();
		stored().trial = true;
		expect(codes(await toSettle(await signedIn(adminWithTwoFactor())))).toEqual([]);
	});
});

describe('resolve_void_dispute', () => {
	it('keeps the void, closes every dispute and tells the players who had one', async () => {
		await disputedByTamsin();
		alsoDisputedBy('kit');
		const before = noticesOf(VERIFIED_EMAIL);
		const answer = await resolve(await signedIn(adminWithTwoFactor()), 'upheld');
		expect(answer.data).toMatchObject({
			code: CODE,
			status: 'voided',
			void_dispute: { open: false, outcome: 'upheld' }
		});
		expect(stored().voidDisputes!.map((d) => d.outcome)).toEqual(['upheld', 'upheld']);
		expect(noticesOf(VERIFIED_EMAIL)).toEqual([...before, ['match_voided', CODE]]);
		const own = (await read(await signedIn(VERIFIED_EMAIL))).data!.void_dispute;
		expect(own).toMatchObject({ my_dispute: 'closed', outcome: 'upheld' });
	});

	it('restores the match as a new confirmed match with the same content', async () => {
		await disputedByTamsin();
		inDates();
		const answer = await resolve(await signedIn(adminWithTwoFactor()), 'restored');
		expect(answer.response.status).toBe(200);
		const made = answer.data!;
		expect(made.code).not.toBe(CODE);
		const old = mockStore.matchOut(stored(), ORGANIZER_EMAIL);
		for (const field of ['played_on', 'format', 'games', 'team_a', 'team_b', 'event'] as const) {
			expect(made[field]).toEqual(old[field]);
		}
		expect(made).toMatchObject({ status: 'confirmed', void_dispute: null });
		expect(old).toMatchObject({ status: 'voided', void_dispute: { outcome: 'restored' } });
		expect(noticesOf(VERIFIED_EMAIL)).toContainEqual(['match_recorded', made.code]);
	});

	it("counts as a settled dispute, so a member who plays can't change the new match", async () => {
		await disputedByTamsin();
		inDates();
		const made = (await resolve(await signedIn(adminWithTwoFactor()), 'restored')).data!;
		expect((await voidMatch(await signedIn(tamsinAsMember()), made.code)).response.status).toBe(
			404
		);
	});

	it("is a 422 under `match` when the match is outside the Event's dates, which the app reads as match.played_on", async () => {
		await disputedByTamsin();
		const admin = await signedIn(adminWithTwoFactor());
		const answer = await resolve(admin, 'restored');
		expect(answer.response.status).toBe(422);
		const error = toAppError(answer.error, answer.response);
		expect(error.kind).toBe('validation');
		expect(error.fields).toEqual({
			'match.played_on': ["The date played must fall within the event's dates."]
		});
		expect(stored().voidDisputes![0].outcome).toBeNull();
		// Keeping the void needs no valid match.
		expect((await resolve(admin, 'upheld')).response.status).toBe(200);
	});

	it('is a 409 duplicate_match when the result was recorded again, and the dispute stays open', async () => {
		await disputedByTamsin();
		inDates();
		const { teamA, teamB, games, playedOn } = stored();
		leagueMatch('AAAAAAAAAA2', { teamA, teamB, games, playedOn });
		const answer = await resolve(await signedIn(adminWithTwoFactor()), 'restored');
		expect(answer.response.status).toBe(409);
		expect(answer.error).toMatchObject({ code: 'duplicate_match' });
		expect(stored().voidDisputes![0].outcome).toBeNull();
	});

	it('is a 404 without the consent of a club it names, and keeping the void needs none', async () => {
		await disputedByTamsin();
		inDates();
		stored().club = { code: UNGRANTED_CLUB, name: 'Marshwalk Racquet Club' };
		const admin = await signedIn(adminWithTwoFactor());
		expect((await resolve(admin, 'restored')).response.status).toBe(404);
		expect(codes(await toSettle(admin))).toEqual([CODE]);
		expect((await resolve(admin, 'upheld')).response.status).toBe(200);
	});

	it('is a 404 for anyone who may not settle, then a 409 with no open dispute', async () => {
		await voided();
		const admin = await signedIn(adminWithTwoFactor());
		expect((await resolve(admin, 'upheld')).response.status).toBe(409);
		expect((await resolve(admin, 'restored')).response.status).toBe(409);
		expect((await resolve(await signedIn(VERIFIED_EMAIL), 'upheld')).response.status).toBe(404);
	});

	it('is a 422 for a blank reason and for an outcome the schema does not list', async () => {
		await disputedByTamsin();
		const answer = await resolve(await signedIn(adminWithTwoFactor()), 'confirmed', ' ');
		expect(answer.response.status).toBe(422);
		expect(answer.error!.errors.map((e) => e.field)).toEqual(['body.outcome', 'body.reason']);
	});
});

describe('correct_disputed_void', () => {
	it('records the given result as a new confirmed match, and tells a player it leaves out', async () => {
		await disputedByTamsin();
		const before = noticesOf(VERIFIED_EMAIL);
		const answer = await correct(await signedIn(adminWithTwoFactor()), {
			team_a: [codeOf('rosa'), codeOf('oren')],
			team_b: [codeOf('idris'), codeOf('kit')]
		});
		expect(answer.response.status).toBe(200);
		expect(answer.data).toMatchObject({ status: 'confirmed', played_on: '2026-11-20' });
		expect(answer.data!.code).not.toBe(CODE);
		expect(mockStore.matchOut(stored(), VERIFIED_EMAIL).void_dispute).toMatchObject({
			outcome: 'corrected',
			my_dispute: 'closed'
		});
		expect(noticesOf(VERIFIED_EMAIL)).toEqual([...before, ['match_voided', CODE]]);
	});

	it('is a 404 when the member joins the new lineup, and a 422 in the body for a wrong date', async () => {
		await disputedByTamsin();
		const admin = await signedIn(adminWithTwoFactor());
		const off = await correct(admin, { played_on: '2026-12-15' });
		expect(off.response.status).toBe(422);
		expect(off.error!.errors[0].field).toBe('body.played_on');
		mockStore.playerByCode(codeOf('oren'))!.accountEmail = ORGANIZER_EMAIL;
		expect((await correct(admin)).response.status).toBe(404);
	});

	it('is a 409 with no open dispute, and duplicate_match for a result already recorded', async () => {
		await voided();
		const admin = await signedIn(adminWithTwoFactor());
		expect((await correct(admin)).error).toMatchObject({ code: 'conflict' });
		alsoDisputedBy('kit');
		const body = newMatch();
		leagueMatch('AAAAAAAAAA3', {
			teamA: body.team_a,
			teamB: body.team_b,
			playedOn: body.played_on,
			games: body.games.map((g) => ({ a: g.team_a, b: g.team_b }))
		});
		expect((await correct(admin)).error).toMatchObject({ code: 'duplicate_match' });
	});

	it('is a 422 for a blank reason', async () => {
		await disputedByTamsin();
		const answer = await correct(await signedIn(adminWithTwoFactor()), { reason: ' ' });
		expect(answer.error!.errors.map((e) => e.field)).toEqual(['body.reason']);
	});
});

/** The seeded match was played before the league began, so a restore needs a day inside it. */
function inDates(): void {
	stored().playedOn = '2026-11-18';
}
