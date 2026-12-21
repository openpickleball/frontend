import { describe, expect, it } from 'vitest';
import { createApi, isAppError, type AppError } from '#lib/api/index.js';
import { buildCode, type MatchCode } from '#lib/domain/index.js';
import { EARLIER_PAGE, EARLIER_MAX_PAGES, findEarlierReports } from './earlier.js';
import { sendReport, type NewReport } from './send.js';

// Made-up players and matches.
const [own, partner, b1, b2] = ['SAM1111', 'AJX1111', 'RBN1111', 'KEN1111'].map((r) =>
	buildCode('player', r)
);
const matchCode = (n: number) =>
	buildCode('match', `MAT1111${String(n).padStart(4, 'A').replaceAll('0', 'A')}`) as MatchCode;
const DAY = '2026-12-18';

const body: NewReport = {
	format: 'doubles',
	played_on: DAY,
	team_a: [own, partner],
	team_b: [b1, b2],
	games: [{ team_a: 11, team_b: 7 }],
	separate_from: []
};

const player = (code: string) => ({ code, display_name: 'Sam Example' });
/** A match as the API sends it: by default another report of the same match, with its scores. */
const dto = (n: number, overrides: Record<string, unknown> = {}) => ({
	code: matchCode(n),
	my_team: 'A',
	my_decision: 'confirm',
	another_match: false,
	confirmed_by_team: { a: true, b: false },
	created_at: `${DAY}T10:00:${String(n).padStart(2, '0')}Z`,
	status: 'pending',
	format: 'doubles',
	played_on: DAY,
	best_of: 1,
	scoring_type: 'side_out',
	game_target: 11,
	win_by: 2,
	score_cap: null,
	team_a: [player(own), player(partner)],
	team_b: [player(b1), player(b2)],
	games: [{ number: 1, team_a: 11, team_b: 7 }],
	event: null,
	club: null,
	sent_by_app: null,
	void_dispute: null,
	viewer_state: 'waiting',
	can_dispute: true,
	can_withdraw_dispute: false,
	rating_change: null,
	...overrides
});
const near = { games: [{ number: 1, team_a: 4, team_b: 11 }] };
const organized = { event: { code: 'E-1', name: 'Made-up League', organizer: 'O-1' } };

const json = (status: number, payload: unknown) =>
	new Response(JSON.stringify(payload), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
const refusal = (status: number, code: string, errors: unknown[] = []) =>
	json(status, { code, message: 'Refused.', errors });
const duplicate = (existing?: string) =>
	refusal(409, 'duplicate_match', [
		{ field: 'match', code: 'duplicate_match', message: 'x', existing_code: existing }
	]);

type Answers = {
	/** The player's matches, newest date first, or an answer for the whole list. */
	list?: unknown[] | (() => Response);
	post?: () => Response;
	/** `GET matches/{code}`. */
	one?: () => Response;
};

/** The real client over these answers, and every request it made. */
function backend({
	list = [],
	post = () => json(201, dto(50)),
	one = () => json(404, {})
}: Answers) {
	const calls: { method: string; url: URL; body: unknown }[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		getCookies: () => 'csrftoken=made-up-token',
		fetch: async (input, init) => {
			const request = new Request(input, init);
			const url = new URL(request.url);
			const sent = request.method === 'POST' ? await request.json() : null;
			calls.push({ method: request.method, url, body: sent });
			if (request.method === 'POST') return post();
			if (!url.pathname.endsWith('/me/matches')) return one();
			if (typeof list === 'function') return list();
			const offset = Number(url.searchParams.get('offset'));
			const limit = Number(url.searchParams.get('limit'));
			return json(200, { items: list.slice(offset, offset + limit), count: list.length });
		}
	});
	const posts = () => calls.filter((call) => call.method === 'POST');
	return { api, calls, posts };
}

async function failure(promise: Promise<unknown>): Promise<AppError> {
	const cause = await promise.then(
		() => null,
		(error: unknown) => error
	);
	if (!isAppError(cause)) throw new Error('expected an AppError');
	return cause;
}
const codes = (result: Awaited<ReturnType<typeof sendReport>>) =>
	result.kind === 'ask' ? result.earlier.map((match) => match.code) : result.kind;

describe('findEarlierReports', () => {
	const lineup = { teamA: [own, partner], teamB: [b1, b2], playedOn: DAY, format: 'doubles' };
	const find = (api: ReturnType<typeof backend>['api']) =>
		findEarlierReports(lineup as Parameters<typeof findEarlierReports>[0], { api });

	it('asks for the format, every state but voided, and the largest page', async () => {
		const { api, calls } = backend({});
		expect(await find(api)).toEqual([]);
		expect(calls).toHaveLength(1);
		const query = calls[0].url.searchParams;
		expect(query.get('format')).toBe('doubles');
		expect(query.getAll('show').sort()).toEqual(
			['confirmed', 'disputed', 'needs-you', 'on-hold', 'waiting'].sort()
		);
		expect(query.get('limit')).toBe('100');
	});

	it('gives only the reports by players of these teams on this day', async () => {
		const { api } = backend({
			list: [
				dto(1, { played_on: '2026-12-19' }),
				dto(2, organized),
				dto(3, { team_b: [player(b1), player(own)], team_a: [player(partner), player(b2)] }),
				dto(4, near),
				dto(5, { team_a: [player(b2), player(b1)], team_b: [player(partner), player(own)] })
			]
		});
		expect((await find(api)).map((m) => m.code)).toEqual([4, 5].map(matchCode));
	});

	it('reads on while the day is not over, and stops at the first older match', async () => {
		const later = Array.from({ length: EARLIER_PAGE }, () => dto(1, { played_on: '2026-12-19' }));
		const older = Array.from({ length: EARLIER_PAGE }, () => dto(2, { played_on: '2026-12-01' }));
		const { api, calls } = backend({ list: [...later, dto(3), ...older, ...older] });
		expect((await find(api)).map((m) => m.code)).toEqual([matchCode(3)]);
		expect(calls).toHaveLength(2);
	});

	it('never reads more than its limit of pages', async () => {
		const { api, calls } = backend({
			list: () => json(200, { items: [dto(1)], count: 1_000_000 })
		});
		expect(await find(api)).toHaveLength(1);
		expect(calls).toHaveLength(EARLIER_MAX_PAGES);
	});

	it.each([
		[refusal(404, 'not_found'), 'server'],
		[refusal(422, 'validation_error'), 'server'],
		[refusal(403, 'forbidden'), 'server'],
		[refusal(500, 'error'), 'server'],
		[refusal(401, 'unauthorized'), 'unauthenticated'],
		[refusal(429, 'throttled'), 'throttled'],
		[refusal(403, 'mfa_required'), 'forbidden'],
		[refusal(403, 'agreements_required'), 'forbidden']
	])('throws a failed read, so it never looks like a refused match (%#)', async (answer, kind) => {
		const { api } = backend({ list: () => answer });
		expect((await failure(find(api))).kind).toBe(kind);
	});
});

describe('sendReport', () => {
	it('sends a match with no earlier report, with the named codes as they are', async () => {
		const { api, posts } = backend({ list: [dto(1)] });
		const named = { ...body, separate_from: [matchCode(1)] };
		const result = await sendReport(named, { api });
		expect(result).toMatchObject({ kind: 'recorded', created: { code: matchCode(50) } });
		expect(posts().map((call) => call.body)).toEqual([named]);
	});

	it('asks and sends nothing while an earlier report is not named, whatever its scores', async () => {
		const { api, posts } = backend({ list: [dto(1, near), dto(2), dto(3)] });
		const result = await sendReport({ ...body, separate_from: [matchCode(3)] }, { api });
		expect(codes(result)).toEqual([2, 1].map(matchCode));
		expect(posts()).toEqual([]);
	});

	it('does not ask about an organizer match, which no player can name', async () => {
		const { api, posts } = backend({ list: [dto(1, { ...near, ...organized })] });
		expect(codes(await sendReport(body, { api }))).toBe('recorded');
		expect(posts()).toHaveLength(1);
	});

	it('sends nothing when the read fails', async () => {
		const { api, posts } = backend({ list: () => refusal(500, 'error') });
		expect((await failure(sendReport(body, { api }))).kind).toBe('server');
		expect(posts()).toEqual([]);
	});

	it('sends once 10 are named, though an 11th is there: no more can be named', async () => {
		const ten = Array.from({ length: 10 }, (_, n) => matchCode(n + 1));
		const { api, posts } = backend({ list: [dto(11, near)] });
		expect(codes(await sendReport({ ...body, separate_from: ten }, { api }))).toBe('recorded');
		expect(posts()).toHaveLength(1);
	});

	it('asks about the match a 409 names, when it arrived after the read', async () => {
		const { api, posts } = backend({
			post: () => duplicate(matchCode(7)),
			one: () => json(200, dto(7))
		});
		expect(codes(await sendReport(body, { api }))).toEqual([matchCode(7)]);
		expect(posts()).toHaveLength(1);
	});

	const ten = Array.from({ length: 10 }, (_, n) => matchCode(n + 11));
	it.each<[string, Answers & { named?: MatchCode[] }]>([
		['an organizer sent', { one: () => json(200, dto(7, organized)) }],
		['the player can not open', { one: () => refusal(404, 'not_found') }],
		['with other teams', { one: () => json(200, dto(7, { team_a: [player(b1), player(own)] })) }],
		['with no code', { post: () => duplicate() }],
		['that is already named', { named: [matchCode(7)], one: () => json(200, dto(7)) }],
		['when 10 are named', { named: ten, one: () => json(200, dto(7)) }]
	])('refuses for a 409 about a match %s', async (_, { named = [], ...answers }) => {
		const { api } = backend({ post: () => duplicate(matchCode(7)), ...answers });
		const error = await failure(sendReport({ ...body, separate_from: named }, { api }));
		expect(error.kind).toBe('duplicate');
	});

	it('does not call it a refusal when the match a 409 names could not be read', async () => {
		const { api } = backend({
			post: () => duplicate(matchCode(7)),
			one: () => refusal(500, 'error')
		});
		expect((await failure(sendReport(body, { api }))).kind).toBe('server');
	});

	it('passes on any other refusal', async () => {
		const { api } = backend({ post: () => refusal(422, 'validation_error') });
		expect((await failure(sendReport(body, { api }))).kind).toBe('validation');
	});
});
