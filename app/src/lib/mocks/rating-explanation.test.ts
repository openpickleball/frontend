/**
 * The mock of `rating_change_explanation` on `GET matches/{code}`, after the backend's
 * `apps/ratings/explanations.py` (ADR 0166): the text about the signed-in player's own change.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { buildCode } from '../domain/codes';
import { COUNTED_EVENT_MATCH, MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { explainChange, type ExplainedMatch } from './rating-explanation';
import { mockStore } from './store';

useMockApi();

const FROM = 'From the ratings before the match, OPEN expected about';
const CANNOT = "We can't explain this change.";
const NONE = "We don't have a rating change to show for this match.";
const SELF_REPORTED =
	'Matches that players report themselves move ratings less than league or tournament matches. ' +
	'When the same two teams report several within 90 days, each one counts less than the one before.';
const NEW_PLAYER =
	'Ratings move more while OPEN is still getting to know a player, and less as they play more.';

/** A doubles match of an Event, by a player OPEN knows, so no general sentence follows. */
const explain = (match: Partial<ExplainedMatch>) =>
	explainChange({
		delta: 0.04,
		actual: 0.53,
		expected: 0.46,
		won: true,
		singles: false,
		reliability: 60,
		selfReported: false,
		...match
	});

describe('explainChange', () => {
	it.each([
		[
			'a gain',
			{},
			`Your team won 53% of the points. ${FROM} 46%. You did better than expected, so your rating went up.`
		],
		[
			'a loss',
			{ delta: -0.03, actual: 0.46, expected: 0.52, won: false },
			`Your team won 46% of the points. ${FROM} 52%. You did less well than expected, so your rating went down.`
		],
		[
			'a win that lowers a rating',
			{ delta: -0.02, actual: 0.52, expected: 0.6 },
			`Your team won the match with 52% of the points. ${FROM} 60%. Ratings follow the share of points, not who wins, so your rating went down.`
		],
		[
			'a loss that raises a rating',
			{ delta: 0.02, actual: 0.48, expected: 0.4, won: false },
			`Your team lost the match with 48% of the points. ${FROM} 40%. Ratings follow the share of points, not who wins, so your rating went up.`
		],
		[
			'no change',
			{ delta: 0 },
			`Your team won 53% of the points. ${FROM} 46%. Your rating stayed the same.`
		],
		[
			'a rise that two decimals hide',
			{ delta: 0.004 },
			`Your team won 53% of the points. ${FROM} 46%. Your rating went up, by less than 0.01.`
		],
		[
			'a fall that two decimals hide',
			{ delta: -0.004, actual: 0.4, won: false },
			`Your team won 40% of the points. ${FROM} 46%. Your rating went down, by less than 0.01.`
		],
		[
			'the share that was expected',
			{ actual: 0.462 },
			'Your team won 46% of the points, about what OPEN expected from the ratings before the match. Your rating barely changed.'
		],
		[
			'singles',
			{ singles: true },
			`You won 53% of the points. ${FROM} 46%. You did better than expected, so your rating went up.`
		],
		['a change the shares do not say', { delta: -0.05 }, CANNOT],
		['a match with no expected share', { expected: undefined }, CANNOT]
	] as const)('says why for %s', (_what, match, text) => {
		expect(explain(match)).toBe(text);
	});

	it('rounds a half up, also after 1 minus a share', () => {
		expect(explain({ actual: 0.525, expected: 1 - 0.535 })).toContain('won 53%');
		expect(explain({ actual: 0.525, expected: 1 - 0.535 })).toContain('about 47%');
	});

	it('ends with one general sentence at most, a new player before a self-reported match', () => {
		expect(explain({ selfReported: true })).toMatch(new RegExp(`went up\\. ${SELF_REPORTED}$`));
		expect(explain({ selfReported: true, reliability: 29 })).toMatch(
			new RegExp(`went up\\. ${NEW_PLAYER}$`)
		);
	});
});

// Tamsin and Bea against Oren and Nell: confirmed and rated, reported by a player.
const AGAINST = buildCode('match', 'N3QH7DFR5KZ');
// Tamsin and Nell against Idris and Saul, whose account is inactive: confirmed and rated.
const WITH_INACTIVE = buildCode('match', 'D9PW5KXE7RM');
// Tamsin and Oren against Rosa and Idris: confirmed and on hold.
const HELD = buildCode('match', 'H2ZA6TQN4CJ');
const IN_EVENT = buildCode('match', COUNTED_EVENT_MATCH);
const OREN_EMAIL = PLAYERS.find((player) => player.key === 'oren')!.accountEmail;

async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
	return api;
}

async function textOf(code: string, email = VERIFIED_EMAIL) {
	const api = await signedIn(email);
	const { data } = await api.open.GET('/api/v1/matches/{code}', { params: { path: { code } } });
	return data!.rating_change_explanation;
}

describe('the text on GET matches/{code}', () => {
	it("is about the signed-in player's own team and change", async () => {
		expect(await textOf(AGAINST)).toBe(
			`Your team won 53% of the points. ${FROM} 46%. You did better than expected, so your rating went up. ${SELF_REPORTED}`
		);
		expect(await textOf(AGAINST, OREN_EMAIL)).toBe(
			`Your team won 48% of the points. ${FROM} 54%. You did less well than expected, so your rating went down. ${SELF_REPORTED}`
		);
	});

	it('has no word on self-reported matches for a match of an Event', async () => {
		expect(await textOf(IN_EVENT)).toBe(
			`Your team won 49% of the points. ${FROM} 46%. You did better than expected, so your rating went up.`
		);
	});

	it('follows a change a test edits', async () => {
		mockStore.matchByCode(AGAINST)!.ratingDelta = 0;
		expect(await textOf(AGAINST)).toContain('Your rating stayed the same.');
	});

	it("can't explain the change while another player is inactive", async () => {
		expect(await textOf(WITH_INACTIVE)).toBe(CANNOT);
	});

	it('says that there is no change to show', async () => {
		delete mockStore.matchByCode(AGAINST)!.ratingDelta;
		expect(await textOf(AGAINST)).toBe(NONE);
	});

	it.each(['pending', 'disputed', 'voided'] as const)('is null for a %s match', async (status) => {
		mockStore.matchByCode(AGAINST)!.status = status;
		expect(await textOf(AGAINST)).toBeNull();
	});

	it('is null for a match on hold', async () => {
		expect(await textOf(HELD)).toBeNull();
	});

	it('is not on the rows of GET me/matches', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		const { data } = await api.open.GET('/api/v1/me/matches', {
			params: { query: { limit: 100 } }
		});
		expect(data!.items.length).toBeGreaterThan(0);
		for (const item of data!.items) expect(item).not.toHaveProperty('rating_change_explanation');
	});
});
