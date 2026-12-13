/**
 * An organizer's member settles the dispute of a void (plan `void-disputes`): the services and
 * what a refusal says, through the real client and the mocks, so each refusal has the shape the
 * API client gives it. Made-up players only.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, isAppError, type Api } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { correctDisputedVoid } from '#lib/features/record-match/index.js';
import { DURING, adminWithTwoFactor, codeOf, signedIn } from '#lib/mocks/event-matches-testing.js';
import { COUNTED_EVENT_MATCH, ORGANIZER_EMAIL, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { hasMfa, mockStore } from '#lib/mocks/store.js';
import { MatchCache } from './cache.svelte.js';
import { findMatchToSettle } from './find-to-settle.js';
import {
	findOrganizerVoidDispute,
	listOrganizerVoidDisputes,
	resolveVoidDispute
} from './services.js';
import { settleProblem } from './settle.js';
import { KIT } from './testing.js';

useMockApi();

const CODE = buildCode('match', COUNTED_EVENT_MATCH) as MatchCode;
const LIST = '*/api/v1/me/matches/organizer-void-disputes';
const RESOLVE = '*/api/v1/matches/:code/void-dispute/resolve';

const cacheOfSession = () =>
	new MatchCache(() => (session.email ? `${session.email}|${KIT}` : null));
const stored = () => mockStore.matchByCode(CODE)!;
/** The match falls inside its league's dates, so it can be restored as it was. */
const inDates = () => {
	stored().playedOn = '2026-11-18';
};

let api: Api;

/** The refusal of a call, as the app sees it. */
async function refusal(call: Promise<unknown>): Promise<AppError> {
	const error = await call.then(
		() => null,
		(cause: unknown) => cause
	);
	if (!isAppError(error)) throw new Error('The call was not refused.');
	return error;
}

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
	session.reset();
	api = await signedIn(adminWithTwoFactor());
	await api.open.POST('/api/v1/organizer/matches/{code}/void', {
		params: { path: { code: CODE } },
		body: { reason: 'It was a practice game.' }
	});
	const player = await signedIn(VERIFIED_EMAIL);
	await player.open.POST('/api/v1/matches/{code}/void-dispute', {
		params: { path: { code: CODE } }
	});
	api = await signedIn(ORGANIZER_EMAIL);
	const account = mockStore.accountByEmail(ORGANIZER_EMAIL)!;
	session.apply({ status: 'signed_in', email: ORGANIZER_EMAIL });
	session.organizers = structuredClone(account.organizers ?? []);
	session.mfaEnrolled = hasMfa(account);
});
afterEach(() => {
	vi.useRealTimers();
	session.reset();
});

/** Another account signs in while the answer is on its way. */
function switchDuring(method: 'get' | 'post', path: string): void {
	server.use(
		http[method](path, async () => {
			session.apply({ status: 'signed_out' });
			session.apply({ status: 'signed_in', email: 'b@example.com' });
			await delay(10);
			return undefined;
		})
	);
}

describe('listOrganizerVoidDisputes and findOrganizerVoidDispute', () => {
	it('give the disputed voids the member may settle, and remember them', async () => {
		const cache = cacheOfSession();
		const page = await listOrganizerVoidDisputes(0, { cache, api });
		expect([page.count, page.items.map((m) => m.code)]).toEqual([1, [CODE]]);
		expect(cache.get(CODE)).toMatchObject({ status: 'voided', voidDispute: { open: true } });
		expect((await findOrganizerVoidDispute(CODE, { api }))?.code).toBe(CODE);
		const other = buildCode('match', 'FXD00000001') as MatchCode;
		expect(await findOrganizerVoidDispute(other, { api })).toBeNull();
	});

	it('ask for nothing without two-factor, or for an account that is no member', async () => {
		server.use(http.get(LIST, () => new HttpResponse('Oops', { status: 500 })));
		session.mfaEnrolled = false;
		expect(await listOrganizerVoidDisputes(0, { api })).toEqual({ items: [], count: 0 });
		session.mfaEnrolled = true;
		session.organizers = [];
		expect(await findOrganizerVoidDispute(CODE, { api })).toBeNull();
	});

	it('are empty with a backend that has no such list, and throw any other failure', async () => {
		server.use(http.get(LIST, () => new HttpResponse('Not found', { status: 404 })));
		expect(await listOrganizerVoidDisputes(0, { api })).toEqual({ items: [], count: 0 });
		expect(await findOrganizerVoidDispute(CODE, { api })).toBeNull();
		server.use(http.get(LIST, () => new HttpResponse('Oops', { status: 500 })));
		await expect(findOrganizerVoidDispute(CODE, { api })).rejects.toMatchObject({ kind: 'server' });
	});

	it("keep A's page out of the cache when B signed in meanwhile", async () => {
		const cache = cacheOfSession();
		switchDuring('get', LIST);
		expect((await listOrganizerVoidDisputes(0, { cache, api })).count).toBe(1);
		expect(cache.get(CODE)).toBeUndefined();
	});

	it('findMatchToSettle finds the match in either list', async () => {
		expect((await findMatchToSettle(CODE, { api }))?.status).toBe('voided');
		const other = buildCode('match', 'FXD00000001') as MatchCode;
		expect(await findMatchToSettle(other, { api })).toBeNull();
	});
});

describe('resolveVoidDispute', () => {
	it('keeps the void, and drops the settled match from the cache', async () => {
		const cache = cacheOfSession();
		await listOrganizerVoidDisputes(0, { cache, api });
		const kept = await resolveVoidDispute(CODE, 'upheld', 'It was practice.', { cache, api });
		expect(kept).toMatchObject({ code: CODE, status: 'voided' });
		expect(cache.get(CODE)).toBeUndefined();
	});

	it('restores it as a new match, kept under its own code only', async () => {
		inDates();
		const cache = cacheOfSession();
		await listOrganizerVoidDisputes(0, { cache, api });
		const restored = await resolveVoidDispute(CODE, 'restored', 'It was a league game.', {
			cache,
			api
		});
		expect(restored.status).toBe('confirmed');
		expect(restored.code).not.toBe(CODE);
		expect(cache.get(restored.code)).toEqual(restored);
		expect(cache.get(CODE)).toBeUndefined();
	});

	it("keeps A's match out of the cache, and B's copy in it, when B signed in meanwhile", async () => {
		inDates();
		const cache = cacheOfSession();
		const before = (await listOrganizerVoidDisputes(0, { api })).items[0];
		switchDuring('post', RESOLVE);
		const sending = resolveVoidDispute(CODE, 'restored', 'Checked.', { cache, api });
		await expect.poll(() => session.email).toBe('b@example.com');
		cache.remember(before);
		const restored = await sending;
		expect(cache.get(restored.code)).toBeUndefined();
		expect(cache.get(CODE)).toEqual(before);
	});

	it('reads the memberships again on a 404', async () => {
		mockStore.removeMembership(ORGANIZER_EMAIL, session.organizers![0].organizer);
		const error = await refusal(resolveVoidDispute(CODE, 'upheld', 'Checked.', { api }));
		expect(error.kind).toBe('not_found');
		expect(session.organizers).toEqual([]);
	});
});

describe('what a refused settle of a void says', () => {
	const restore = (reason = 'Checked.') =>
		refusal(resolveVoidDispute(CODE, 'restored', reason, { api }));

	it("gives the API's reasons and offers the correction, when the match can't be restored", async () => {
		const problem = settleProblem(await restore(), 'restore');
		expect(problem).toEqual({
			kind: 'other',
			text: "The match can't be restored as it was recorded.",
			reasons: ["The date played must fall within the event's dates."],
			correct: true
		});
	});

	it('says the result was recorded again, for a copy of it', async () => {
		inDates();
		const copy = structuredClone(stored());
		mockStore.state.matches.push({
			...copy,
			code: buildCode('match', 'FXD00000001'),
			status: 'confirmed',
			organizerVoidedAt: undefined,
			voidDisputes: undefined
		});
		expect(settleProblem(await restore(), 'restore')).toEqual({
			kind: 'other',
			text: "This result was already recorded again as another match, so this one can't be restored. You can keep the void."
		});
	});

	it('is a conflict once it is settled, in the words of a void', async () => {
		await resolveVoidDispute(CODE, 'upheld', 'Checked.', { api });
		const error = await refusal(resolveVoidDispute(CODE, 'restored', 'Checked.', { api }));
		expect(settleProblem(error, 'restore')).toEqual({
			kind: 'conflict',
			text: 'This void is no longer disputed, so there is nothing to settle.'
		});
		expect(settleProblem(error, 'uphold').kind).toBe('conflict');
	});

	it('leaves a blank reason to its field', async () => {
		const error = await restore('');
		expect(Object.keys(error.fields)).toEqual(['reason']);
		expect(settleProblem(error, 'restore').reasons).toBeUndefined();
	});

	it('says what it says today for a dispute of a score', async () => {
		const error = await restore();
		expect(settleProblem(error, 'resolve')).toEqual({
			kind: 'other',
			text: "We couldn't settle the dispute. Try again."
		});
	});
});

describe('correctDisputedVoid', () => {
	const fixed = () => {
		const old = stored();
		return {
			format: 'doubles' as const,
			playedOn: '2026-11-18',
			teamA: [codeOf('tamsin'), codeOf('rosa')],
			teamB: [codeOf('idris'), codeOf('kit')],
			games: old.games.map(() => ({ teamA: 11, teamB: 4 })),
			gameTarget: 11 as const,
			scoringType: 'side_out' as const
		};
	};

	it('records the right result as a new match, with the reason', async () => {
		const { match } = await correctDisputedVoid(CODE, fixed(), 'The sheet says 11 to 4.', { api });
		expect(match.status).toBe('confirmed');
		expect(match.code).not.toBe(CODE);
		expect((await listOrganizerVoidDisputes(0, { api })).count).toBe(0);
		const again = await refusal(correctDisputedVoid(CODE, fixed(), 'Again.', { api }));
		expect(again.kind).toBe('conflict');
	});

	it('reads the memberships again on a 404, and puts a blank reason on its field', async () => {
		const blank = await refusal(correctDisputedVoid(CODE, fixed(), '', { api }));
		expect(Object.keys(blank.fields)).toEqual(['reason']);
		mockStore.removeMembership(ORGANIZER_EMAIL, session.organizers![0].organizer);
		const error = await refusal(correctDisputedVoid(CODE, fixed(), 'Checked.', { api }));
		expect(error.kind).toBe('not_found');
		expect(session.organizers).toEqual([]);
	});

	it('catches a score the rules refuse before sending anything', async () => {
		const tied = { ...fixed(), games: [{ teamA: 11, teamB: 11 }] };
		expect((await refusal(correctDisputedVoid(CODE, tied, 'x', { api }))).status).toBeNull();
	});
});
