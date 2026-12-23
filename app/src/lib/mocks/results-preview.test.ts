/**
 * The mock's `preview_results_file`, as the backend answers it (backend ADR 0155): the report an
 * upload of the same file would give, with nothing stored, and no code for a match that doesn't
 * exist yet. Also the score checks and the possible repeat that both share. Made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api';
import { signedIn } from './event-matches-testing';
import { MANAGER_EMAIL, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

const EVENT = 'E-SEED-0002';
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const [a, b, c, d] = PLAYERS;
type Player = (typeof PLAYERS)[number];

/** A singles row. `scores` holds the filled score cells, from `teamAGame1` on. */
function row(x: Player, y: Player, scores = '11,7', day = '2026-10-10', name = x.displayName) {
	const cells = scores.split(',');
	const games = Array.from({ length: 10 }, (_, i) => cells[i] ?? '').join(',');
	return `S,RALLY,,${day},${name},${x.code},,,${y.displayName},${y.code},,,${games}`;
}
const csv = (...rows: string[]) => [HEADER, ...rows].join('\n');

type Fields = { target?: string; event?: string };

function body(content: BlobPart, target?: string) {
	const form = new FormData();
	form.set('file', new Blob([content]), 'results.csv');
	if (target) form.set('game_target', target);
	return { body: {} as never, bodySerializer: () => form };
}

const preview = (api: Api, content: BlobPart, { target, event = EVENT }: Fields = {}) =>
	api.open.POST('/api/v1/organizer/events/{code}/results-files/preview', {
		params: { path: { code: event } },
		...body(content, target)
	});

const upload = (api: Api, content: BlobPart) =>
	api.open.POST('/api/v1/organizer/events/{code}/results-files', {
		params: { path: { code: EVENT } },
		...body(content)
	});

/** The report of an upload, once it is done. */
async function report(api: Api, content: BlobPart) {
	const code = (await upload(api, content)).data!.code;
	const read = () =>
		api.open.GET('/api/v1/organizer/results-files/{code}', { params: { path: { code } } });
	await read();
	return (await read()).data!;
}

describe('POST organizer/events/{code}/results-files/preview', () => {
	it('gives the report of an upload, with no code for a match not recorded yet', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const text = csv(
			row(a, b),
			row(c, d, '11,5', '10/10/2026'),
			row(a, b),
			row(a, c, '11,4', '2026-10-11', 'Pat Example')
		);
		const { data } = await preview(api, text);
		expect(data).toMatchObject({ error: null, recorded: 2, duplicates: 1, failed: 1 });
		expect(data!.rows.map((r) => [r.row, r.sequence, r.result, r.match])).toEqual([
			[2, 1, 'recorded', null],
			[3, 2, 'failed', null],
			[4, 3, 'duplicate', null],
			[5, 4, 'recorded', null]
		]);
		expect(data!.rows[2].issues[0].message).toMatch(/^This match was already submitted\. If/);
		expect(data!.rows[3].warnings[0].code).toBe('name_mismatch');

		const real = await report(api, text);
		expect(real.rows.map((r) => r.result)).toEqual(data!.rows.map((r) => r.result));
	});

	it('names the match a row repeats when OPEN has it', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const recorded = (await report(api, csv(row(a, b)))).rows[0].match;
		const { data } = await preview(api, csv(row(a, b)));
		expect(data!.rows[0]).toMatchObject({ result: 'duplicate', match: recorded });
		expect(data!.rows[0].issues[0].message).toContain(`submitted as ${recorded}.`);
	});

	it('stores nothing, whatever the file', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const before = JSON.stringify(mockStore.state);
		await preview(api, csv(row(a, b)));
		await preview(api, 'matchType\nS');
		expect(JSON.stringify(mockStore.state)).toBe(before);
	});

	it('answers 200 with the error of a file that would fail as a whole, and no rows', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const empty = { recorded: 0, duplicates: 0, failed: 0, rows: [] };
		expect((await preview(api, HEADER)).data).toEqual({ error: 'no_rows', ...empty });
		const notText = new Uint8Array([0xff, 0xfe, 0x41]);
		expect((await preview(api, notText)).data).toEqual({ error: 'not_utf8', ...empty });
	});

	it('drops one byte order mark, as the backend does, and not two', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		expect((await preview(api, `\uFEFF${csv(row(a, b))}`)).data!.error).toBeNull();
		expect((await preview(api, `\uFEFF\uFEFF${csv(row(a, b))}`)).data!.error).toBe('bad_header');
	});

	it('refuses what an upload refuses, in the same order', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const large = 'x'.repeat(1_048_577);
		expect((await preview(api, large, { target: '12' })).response.status).toBe(422);
		expect((await preview(api, large, { event: 'E-NONE' })).response.status).toBe(404);
		vi.setSystemTime(new Date('2026-12-30T12:00:00Z'));
		const steppedUp = vi.spyOn(mockStore, 'steppedUp').mockReturnValue(true);
		expect((await preview(api, large)).response.status).toBe(413);
		const closed = await preview(api, csv(row(a, b)));
		expect(closed.response.status).toBe(409);
		expect(closed.error).toMatchObject({ code: 'change_window_closed' });
		steppedUp.mockReturnValue(false);
		const old = await preview(api, large, { event: 'E-NONE' });
		expect(old.response.status).toBe(403);
		expect(old.error).toMatchObject({ code: 'reauthentication_required' });
	});

	it('is a 404 for anyone who may not manage the Event', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		mockStore.accountByEmail(VERIFIED_EMAIL)!.organizers = undefined;
		vi.spyOn(mockStore, 'steppedUp').mockReturnValue(true);
		expect((await preview(api, csv(row(a, b)))).response.status).toBe(404);
	});
});

describe('the rows of a results file', () => {
	const issuesOf = async (scores: string, target?: string) => {
		const api = await signedIn(MANAGER_EMAIL);
		const { data } = await preview(api, csv(row(a, b, scores)), { target });
		return data!.rows[0].issues.map((issue) => [issue.code, issue.columns]);
	};

	it.each([
		['11,11', 'tie'],
		['9,7', 'target_not_reached'],
		['11,10', 'not_won_by_two'],
		['15,7', 'played_past_target'],
		['11,x', 'invalid_score'],
		['11,', 'incomplete_game']
	])('fails a game of %s with %s, on its two columns', async (scores, code) => {
		expect(await issuesOf(scores)).toEqual([[code, ['teamAGame1', 'teamBGame1']]]);
	});

	it('checks the games against the game target of the upload', async () => {
		expect(await issuesOf('11,7', '15')).toEqual([
			['target_not_reached', ['teamAGame1', 'teamBGame1']]
		]);
		expect(await issuesOf('15,7', '15')).toEqual([]);
	});

	it('fails a gap between games, and games that nobody wins', async () => {
		expect(await issuesOf('11,7,,,11,4')).toEqual([['missing_game', ['teamAGame2', 'teamBGame2']]]);
		expect((await issuesOf('11,7,7,11')).map(([code]) => code)).toEqual(['cannot_infer']);
		expect((await issuesOf('')).map(([code]) => code)).toEqual(['no_games']);
	});

	it('warns that a match may repeat one with other scores that the file does not list', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		await report(api, csv(row(a, b)));
		const alone = await preview(api, csv(row(b, a, '11,3')));
		expect(alone.data!.rows[0]).toMatchObject({
			result: 'recorded',
			warnings: [
				{
					columns: [],
					code: 'possible_duplicate',
					message: 'This match may repeat an earlier match. It is held for review.'
				}
			]
		});
		const both = await preview(api, csv(row(a, b), row(b, a, '11,3')));
		expect(both.data!.rows.map((r) => r.result)).toEqual(['duplicate', 'recorded']);
		expect(both.data!.rows[1].warnings).toEqual([]);
	});

	it('keeps the name warning of a row that is only too old', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const old = row(a, b, '11,7', '2026-08-01', 'Pat Example');
		const { data } = await preview(api, csv(old));
		expect(data!.rows[0]).toMatchObject({
			result: 'failed',
			issues: [{ code: 'too_old' }],
			warnings: [{ code: 'name_mismatch' }]
		});
	});
});
