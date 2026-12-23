import { describe, expect, it } from 'vitest';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { cantSay, evenSentence, groupWords } from './copy.js';
import { byEvenness, fetchEvenTeams, splits, type Pairing } from './even-teams.js';
import type { ChancePlayer, ChanceQuestion, MatchChance } from './services.js';

// The three ways to split four players. Made-up codes, ratings and chances.

const [ME, A, B, C] = ['P-ME', 'P-A', 'P-B', 'P-C'];
const QUESTION = { own: ME, others: [A, B, C] };

const failure = (status: number | null, kind: AppErrorKind = 'server', retryAfter?: number) =>
	new AppError({ status, kind, code: 'x', message: 'x', fields: {}, retryAfter });

function answer(
	{ format, team, opponents }: ChanceQuestion,
	winPercent: number | null,
	ratings: Record<string, number | null> = {}
): MatchChance {
	const player = (side: ChancePlayer['side']) => (code: string) => {
		const value = code in ratings ? ratings[code] : 3.5;
		return {
			code,
			side,
			rating: value === null ? null : { value, reliabilityLevel: 'new' as const }
		};
	};
	const players = [...team.map(player('team')), ...opponents.map(player('opponents'))];
	return {
		format,
		gameTarget: 11,
		winBy: 2,
		bestOf: 1,
		winPercent,
		players,
		unrated: players.filter(({ rating }) => !rating).map(({ code }) => code),
		demonstration: true
	};
}

type Reply = number | AppError | ((question: ChanceQuestion) => MatchChance);
/** Answers by who the partner is. */
const replies = (by: Record<string, Reply>) => async (question: ChanceQuestion) => {
	const reply = by[question.team[1]];
	if (reply instanceof AppError) throw reply;
	return typeof reply === 'number' ? answer(question, reply) : reply(question);
};
const ask = (by: Record<string, Reply>) => fetchEvenTeams(QUESTION, replies(by));

const pairs = (...percents: number[]): Pairing[] =>
	splits([A, B, C]).map((way, index) => ({ ...way, winPercent: percents[index] }));
const order = (...percents: number[]) =>
	byEvenness(pairs(...percents)).map((group) => group.map(({ winPercent }) => winPercent));

describe('fetchEvenTeams', () => {
	it('asks at once for each other player as your partner, you always on team', async () => {
		const asked: ChanceQuestion[] = [];
		void fetchEvenTeams(QUESTION, (question) => {
			asked.push(question);
			return new Promise(() => {});
		});
		expect(asked).toEqual([
			{ format: 'doubles', team: [ME, A], opponents: [B, C] },
			{ format: 'doubles', team: [ME, B], opponents: [A, C] },
			{ format: 'doubles', team: [ME, C], opponents: [A, B] }
		]);
	});

	it('keeps each chance with its own teams, as sent', async () => {
		const teams = await ask({ [A]: 40, [B]: 35, [C]: 48 });
		expect(teams.kind).toBe('compared');
		expect(teams).toHaveProperty('pairings', pairs(40, 35, 48));
	});

	it.each([[500], [null]])(
		'is missing one after a failure (%s), never compared',
		async (status) => {
			const error = failure(status);
			const teams = await ask({ [A]: 40, [B]: error, [C]: 48 });
			expect(teams).toMatchObject({ kind: 'missing', error });
			expect(teams).toHaveProperty(
				'pairings',
				pairs(40, 0, 48).map((pair, index) => (index === 1 ? { ...pair, winPercent: null } : pair))
			);
		}
	);

	it('names the wait when one of two failures is a 429', async () => {
		const wait = failure(429, 'throttled', 20);
		expect(await ask({ [A]: failure(500), [B]: wait, [C]: 48 })).toMatchObject({
			kind: 'missing',
			error: wait
		});
	});

	it.each([[404], [503]])('fails as a whole after one %s', async (status) => {
		const error = failure(status);
		await expect(ask({ [A]: 40, [B]: failure(500), [C]: error })).rejects.toBe(error);
	});

	it('fails with the 404 when there is a 503 too', async () => {
		const error = failure(404);
		await expect(ask({ [A]: failure(503), [B]: error, [C]: 40 })).rejects.toBe(error);
	});

	it('fails when no request is answered', async () => {
		const error = failure(null, 'network');
		await expect(ask({ [A]: error, [B]: error, [C]: error })).rejects.toBe(error);
	});

	it('is changed when the answers have different ratings, whatever else happened', async () => {
		const other: Reply = (question) => answer(question, 48, { [B]: 3.501 });
		expect(await ask({ [A]: 40, [B]: 35, [C]: other })).toEqual({ kind: 'changed' });
		expect(await ask({ [A]: 40, [B]: failure(500), [C]: other })).toEqual({ kind: 'changed' });
		const first: Reply = (question) => answer(question, null, { [B]: null });
		expect(await ask({ [A]: first, [B]: 35, [C]: 48 })).toEqual({ kind: 'changed' });
	});

	it('is unrated when a player has no rating, even with a request missing', async () => {
		const none: Reply = (question) => answer(question, null, { [B]: null });
		expect(await ask({ [A]: none, [B]: none, [C]: none })).toMatchObject({
			kind: 'unrated',
			answer: { unrated: [B] }
		});
		expect(await ask({ [A]: none, [B]: failure(500), [C]: none })).toMatchObject({
			kind: 'unrated'
		});
	});
});

describe('byEvenness', () => {
	it('puts the chance closest to 50 first, on either side of it', () => {
		expect(order(40, 35, 48)).toEqual([[48], [40], [35]]);
		expect(order(64, 47, 39)).toEqual([[47], [39], [64]]);
	});

	it('counts the same distance as equal, in the order picked', () => {
		expect(order(44, 37, 56)).toEqual([[44, 56], [37]]);
		expect(order(56, 50, 44)).toEqual([[50], [56, 44]]);
		expect(order(60, 40, 40)).toEqual([[60, 40, 40]]);
	});

	it('tells one point apart', () => {
		expect(order(44, 57, 1)).toEqual([[44], [57], [1]]);
	});
});

describe('the words', () => {
	const equal = (who: string) => `${who} are equally even, after rounding to a whole percent.`;

	it('names each group, and says when pairings are equal', () => {
		expect(groupWords([1, 1, 1])).toEqual([
			{ label: 'Most even', equal: null },
			{ label: 'Next', equal: null },
			{ label: 'Least even', equal: null }
		]);
		expect(groupWords([2, 1])).toEqual([
			{ label: 'Most even', equal: equal('These two') },
			{ label: 'Least even', equal: null }
		]);
		expect(groupWords([1, 2])).toEqual([
			{ label: 'Most even', equal: null },
			{ label: 'Less even', equal: equal('These two') }
		]);
		expect(groupWords([3])).toEqual([{ label: 'All equally even', equal: equal('All three') }]);
	});

	const say = (...percents: number[]) =>
		evenSentence(byEvenness(pairs(...percents))[0], (code) => `<${code}>`);

	it('says the most even teams, or that they are equal, as an estimate', () => {
		expect(say(40, 35, 48)).toBe(
			'The most even teams are you and <P-C> against <P-A> and <P-B>. Your team has an estimated 48% chance to win.'
		);
		expect(say(44, 37, 56)).toBe(
			'By our estimates, two ways to split are equally even: you and <P-A>, or you and <P-C>.'
		);
		expect(say(50, 50, 50)).toBe('By our estimates, all three ways to split are equally even.');
	});

	it('names a wait only after a 429', () => {
		const plain = "So we can't say which teams are the most even.";
		expect(cantSay(null)).toBe(plain);
		expect(cantSay(failure(500))).toBe(plain);
		expect(cantSay(failure(429, 'throttled', 20))).toBe(`${plain} Try again in 20 seconds.`);
	});

	it('has no betting words', () => {
		const built = [say(40, 35, 48), say(44, 37, 56), say(50, 50, 50), cantSay(null)];
		for (const text of built) {
			expect(text).not.toMatch(/\b(odds|bets?|betting|wager|favou?rites?|underdogs?|gambl\w*)\b/i);
		}
	});
});
