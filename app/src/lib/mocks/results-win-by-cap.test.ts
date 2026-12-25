/**
 * The win-by margin and the score cap of a results file, as the backend takes them
 * (`create_results_file` and `preview_results_file` in `apps/matches/api.py`): one of each for the
 * whole file, checked and stored with every match. Made-up players.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api';
import { signedIn } from './event-matches-testing';
import { MANAGER_EMAIL, PLAYERS } from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

const EVENT = 'E-SEED-0002';
const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const [a, b] = PLAYERS;
/** A file with one singles match of one game. */
const csv = (scores: string) =>
	`${HEADER}\nS,RALLY,,2026-10-10,${a.displayName},${a.code},,,${b.displayName},${b.code},,,${scores},,,,,,,,`;

type Options = Partial<Record<'game_target' | 'win_by' | 'score_cap' | 'location', string>>;
function body(scores: string, options: Options) {
	const form = new FormData();
	form.set('file', new Blob([csv(scores)]), 'results.csv');
	for (const [name, value] of Object.entries(options)) form.set(name, value);
	return { params: { path: { code: EVENT } }, body: {} as never, bodySerializer: () => form };
}
const preview = (api: Api, scores: string, options: Options = {}) =>
	api.open.POST('/api/v1/organizer/events/{code}/results-files/preview', body(scores, options));
const upload = (api: Api, scores: string, options: Options = {}) =>
	api.open.POST('/api/v1/organizer/events/{code}/results-files', body(scores, options));

const issues = (error: unknown) =>
	(error as { errors: { field: string; message: string }[] }).errors.map(
		({ field, message }) => `${field}: ${message}`
	);

describe('the win by and the score cap of a results file', () => {
	it.each([
		['11,10', { win_by: '1' }, { winBy: 1, scoreCap: null }],
		['15,14', { score_cap: '15' }, { winBy: 2, scoreCap: 15 }]
	] as const)('checks and stores a %s game with %o', async (scores, options, stored) => {
		const api = await signedIn(MANAGER_EMAIL);
		expect((await preview(api, scores, options)).data).toMatchObject({ recorded: 1, failed: 0 });

		const { data, response } = await upload(api, scores, options);
		expect(response.status).toBe(202);
		const sent = { win_by: stored.winBy, score_cap: stored.scoreCap };
		expect(data).toMatchObject(sent);
		const match = mockStore.state.matches.find((m) => m.resultsFile === data!.code);
		expect(match).toMatchObject({ gameTarget: 11, ...stored });
		const read = await api.open.GET('/api/v1/organizer/results-files/{code}', {
			params: { path: { code: data!.code } }
		});
		expect(read.data).toMatchObject(sent);
	});

	it.each([
		['11,10', 'not_won_by_two'],
		['15,14', 'played_past_target']
	])('fails a %s game when neither is sent, which means 2 and none', async (scores, code) => {
		const api = await signedIn(MANAGER_EMAIL);
		const checked = await preview(api, scores);
		expect(checked.data).toMatchObject({ recorded: 0, failed: 1 });
		expect(checked.data!.rows[0].issues.map((issue) => issue.code)).toEqual([code]);
		expect((await upload(api, scores)).data).toMatchObject({ win_by: 2, score_cap: null });
	});

	it('shows an upload kept from before the two settings as win by 2 with no cap', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		const code = (await upload(api, '11,7')).data!.code;
		const file = mockStore.state.resultsFiles!.at(-1)!;
		delete file.winBy;
		delete file.scoreCap;
		const read = await api.open.GET('/api/v1/organizer/results-files/{code}', {
			params: { path: { code } }
		});
		expect(read.data).toMatchObject({ win_by: 2, score_cap: null });
	});

	it.each([
		[{ win_by: '3' }, 'form.win_by: Input should be 1 or 2'],
		[
			{ score_cap: 'x' },
			'form.score_cap: Input should be a valid integer, unable to parse string as an integer'
		],
		[{ score_cap: '11' }, 'form.score_cap: The score cap must be above the game target.'],
		[
			{ score_cap: '15', game_target: '15' },
			'form.score_cap: The score cap must be above the game target.'
		]
	])('refuses %o, in the check and the upload', async (options, issue) => {
		const api = await signedIn(MANAGER_EMAIL);
		for (const send of [preview, upload]) {
			const { error, response } = await send(api, '11,7', options);
			expect(response.status).toBe(422);
			expect(issues(error)).toEqual([issue]);
		}
		expect(mockStore.state.resultsFiles ?? []).toEqual([]);
	});

	it('asks for a recent two-factor step before it compares the cap with the target', async () => {
		const api = await signedIn(MANAGER_EMAIL);
		mockStore.ageSteps();
		expect((await preview(api, '11,7', { score_cap: '11' })).response.status).toBe(403);
	});
});
