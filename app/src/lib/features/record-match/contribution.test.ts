/** The line about the matches a player has played in (frontend#913). Made-up numbers and codes. */
import { describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { contributionLine, contributionToast, readContribution } from './contribution.js';

const own = buildCode('player', '4RWN8TQ') as PlayerCode;
const LINE = "Not counting this one, you've played in 12 of the 3,430+ matches improving OPEN.";

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

/** An API whose answers are these, and the paths it was asked for, in order. */
function answering(answers: { network: () => Response; stats?: () => Response }) {
	const asked: string[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => '',
		fetch: async (input, init) => {
			const { pathname } = new URL(new Request(input, init).url);
			asked.push(pathname);
			if (pathname === '/api/v1/status/network') return answers.network();
			return answers.stats?.() ?? json({}, 500);
		}
	});
	return { api, asked };
}
const total = (count: number | null) => () =>
	json({ matches_total: { count, below_threshold: count === null } });
const stats = (played: Record<string, number>) => () =>
	json({
		demonstration: true,
		stats: Object.fromEntries(
			Object.entries(played).map(([format, count]) => [format, { matches_played: count }])
		)
	});
const NETWORK = '/api/v1/status/network';
const STATS = `/api/v1/players/${own}/stats`;

describe('contributionLine', () => {
	it.each([
		[12, 990, null],
		[12, null, null],
		[0, 3430, null],
		[12, 1000, LINE.replace('3,430', '1,000')],
		[12, 3430, LINE],
		[
			1234,
			1234560,
			"Not counting this one, you've played in 1,234 of the 1,234,560+ matches improving OPEN."
		]
	])('%s of %s is %s', (played, count, line) => {
		expect(contributionLine(played, count)).toBe(line);
	});
});

describe('contributionToast', () => {
	it('says the line under the thanks for 10 seconds, and changes nothing without one', () => {
		expect(contributionToast(LINE)).toMatchObject({ description: LINE, duration: 10_000 });
		expect(contributionToast(null)).toBeUndefined();
	});
});

describe('readContribution', () => {
	it.each<[string, Record<string, number>]>([
		['singles only', { singles: 12 }],
		['doubles only', { doubles: 12 }],
		[
			'both, with the categories that doubles already holds',
			{ singles: 5, doubles: 7, mixed_doubles: 4, doubles_women: 3 }
		]
	])('counts %s', async (_, played) => {
		const { api, asked } = answering({ network: total(3430), stats: stats(played) });
		expect(await readContribution(own, { api })).toBe(LINE);
		expect(asked).toEqual([NETWORK, STATS]);
	});

	it.each([
		['below the minimum', total(990)],
		['with no total', total(null)],
		['after a failed total', () => json({}, 503)]
	])('gives nothing and asks for no stats %s', async (_, network) => {
		const { api, asked } = answering({ network, stats: stats({ doubles: 12 }) });
		expect(await readContribution(own, { api })).toBeNull();
		expect(asked).toEqual([NETWORK]);
	});

	it.each([
		['the player has no match that counts', stats({})],
		['the stats fail', () => json({}, 500)],
		['the stats are not found', () => json({ detail: 'Not found.' }, 404)]
	])('gives nothing when %s', async (_, answer) => {
		const { api, asked } = answering({ network: total(3430), stats: answer });
		expect(await readContribution(own, { api })).toBeNull();
		expect(asked).toEqual([NETWORK, STATS]);
	});

	it('gives nothing without a connection', async () => {
		const { api } = answering({
			network: () => {
				throw new TypeError('Failed to fetch');
			}
		});
		expect(await readContribution(own, { api })).toBeNull();
	});
});
