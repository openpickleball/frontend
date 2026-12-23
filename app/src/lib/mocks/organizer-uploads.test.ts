/**
 * An Event's results files for its organizer (plan `uploaded-matches`), through the real client:
 * the list, the matches one file recorded, and the void of a whole file. They follow the backend's
 * `list_event_results_files`, `list_event_matches`, `void_results_file` and
 * `get_results_file_void` (`apps/matches/api.py`, backend ADR 0154). Only made-up data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api';
import {
	DAY_AFTER,
	DISPUTED,
	DURING,
	LAST_DAY,
	LEAGUE,
	adminWithTwoFactor,
	codeOf,
	failedRow,
	leagueMatch,
	leagueUpload,
	newMatch,
	signedIn,
	tamsinAsMember
} from './event-matches-testing';
import { MANAGER_EMAIL, ORGANIZER_EMAIL, VERIFIED_EMAIL } from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
});
afterEach(() => {
	vi.useRealTimers();
});

const FILE = 'F-MOCK-0100';
const listFiles = (api: Api, query: { limit?: number; offset?: number } = {}, code = LEAGUE) =>
	api.open.GET('/api/v1/organizer/events/{code}/results-files', {
		params: { path: { code }, query }
	});
const listMatches = (api: Api, query: object, code = LEAGUE) =>
	api.open.GET('/api/v1/organizer/events/{code}/matches', { params: { path: { code }, query } });
const voidFile = (api: Api, reason: unknown = 'The wrong file.', code = FILE) =>
	api.open.POST('/api/v1/organizer/results-files/{code}/void', {
		params: { path: { code } },
		body: { reason } as { reason: string }
	});
const readVoid = (api: Api, code = FILE) =>
	api.open.GET('/api/v1/organizer/results-files/{code}/void', { params: { path: { code } } });
const statusOf = (code: string) => mockStore.matchByCode(code)?.status;

const inTrial = (email: string) => {
	const membership = mockStore.accountByEmail(email)!.organizers![0];
	membership.in_trial = true;
};

describe('list_event_results_files', () => {
	it("lists the Event's files newest first, with their counts and who may read the report", async () => {
		const api = await signedIn(adminWithTwoFactor());
		const match = leagueMatch('AAAAAAAAAA1');
		leagueUpload(FILE, [match], { uploader: MANAGER_EMAIL });
		const mine = leagueUpload('F-MOCK-0101', [], { createdAt: '2026-11-21T10:00:00Z' });
		mine.rows.push(failedRow(2));
		leagueUpload('F-MOCK-0102', [], { event: 'E-SEED-0002' });
		const { data } = await listFiles(api);
		expect(data).toEqual({
			items: [
				{
					code: 'F-MOCK-0101',
					status: 'done',
					error: null,
					created_at: '2026-11-21T10:00:00Z',
					processed_at: '2026-11-20T10:00:05Z',
					recorded: 0,
					duplicates: 0,
					failed: 1,
					can_read_report: true
				},
				expect.objectContaining({ code: FILE, recorded: 1, can_read_report: false })
			],
			count: 2
		});
		const second = await listFiles(api, { limit: 1, offset: 1 });
		expect(second.data?.items.map((f) => f.code)).toEqual([FILE]);
	});

	it('shows a new file pending with the rows so far, then done', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const matches = [leagueMatch('AAAAAAAAAA1'), leagueMatch('AAAAAAAAAA2')];
		leagueUpload(FILE, matches, { reads: 0 });
		const first = (await listFiles(api)).data!.items[0];
		expect(first).toMatchObject({ status: 'pending', recorded: 1, processed_at: null });
		expect((await listMatches(api, { results_file: FILE })).data?.count).toBe(1);
		const second = (await listFiles(api)).data!.items[0];
		expect(second).toMatchObject({ status: 'done', recorded: 2 });
		expect((await listMatches(api, { results_file: FILE })).data?.count).toBe(2);
	});

	it('is a 404 for anyone who may not manage the Event', async () => {
		mockStore.turnOnTwoFactor(VERIFIED_EMAIL);
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await listFiles(api)).response.status).toBe(404);
	});
});

describe("list_event_matches with a file's code", () => {
	it('lists only its matches, in the order of the file, with their labels', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const late = leagueMatch('AAAAAAAAAA1', { playedOn: '2026-11-20', eventLabel: 'Final' });
		const early = leagueMatch('AAAAAAAAAA2', { playedOn: '2026-11-10' });
		leagueMatch('AAAAAAAAAA3');
		leagueUpload(FILE, [late, early]);
		const { data } = await listMatches(api, { results_file: FILE.toLowerCase() });
		expect(data?.items.map((m) => [m.code, m.event_label, m.results_file])).toEqual([
			[late.code, 'Final', FILE],
			[early.code, '', FILE]
		]);
	});

	it('refuses a file of another Event and an unknown one with the same 422', async () => {
		const api = await signedIn(adminWithTwoFactor());
		leagueUpload(FILE, [], { event: 'E-SEED-0002' });
		for (const results_file of [FILE, 'nothing']) {
			const { error, response } = await listMatches(api, { results_file });
			expect(response.status).toBe(422);
			expect(error).toMatchObject({
				errors: [
					{
						field: 'query.results_file',
						code: 'invalid',
						message: 'This Event has no results file with this OPEN Code.'
					}
				]
			});
		}
	});

	it('filters by any of several statuses, and refuses an unknown one', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const pending = leagueMatch('AAAAAAAAAA1', { status: 'pending' });
		const voided = leagueMatch('AAAAAAAAAA2', { status: 'voided' });
		leagueUpload(FILE, [pending, voided, leagueMatch('AAAAAAAAAA3')]);
		const { data } = await listMatches(api, { results_file: FILE, status: ['pending', 'voided'] });
		expect(data?.items.map((m) => m.code)).toEqual([pending.code, voided.code]);
		const all = await listMatches(api, { status: ['disputed'] });
		expect(all.data?.items.map((m) => m.code)).toEqual([DISPUTED]);
		expect((await listMatches(api, { status: ['lost'] })).response.status).toBe(422);
	});

	it('keeps the label on a correction, which is not in the file', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const match = leagueMatch('AAAAAAAAAA1', { eventLabel: 'Final' });
		leagueUpload(FILE, [match]);
		await api.open.POST('/api/v1/organizer/matches/{code}/correction', {
			params: { path: { code: match.code } },
			body: { ...newMatch(), reason: 'Wrong score.' }
		});
		const file = await listMatches(api, { results_file: FILE });
		expect(file.data?.items.map((m) => m.status)).toEqual(['voided']);
		const all = await listMatches(api, {});
		const corrected = all.data?.items.find((m) => m.status === 'confirmed' && m.event_label);
		expect(corrected).toMatchObject({ event_label: 'Final', results_file: null });
	});

	it('keeps the label when a new score settles a dispute, or the dispute of a void', async () => {
		const disputed = leagueMatch('AAAAAAAAAA1', { eventLabel: 'Final', status: 'disputed' });
		const voided = leagueMatch('AAAAAAAAAA2', {
			eventLabel: 'Semifinal',
			status: 'voided',
			voidDisputes: [{ player: codeOf('bea'), openedAt: DURING.toISOString(), outcome: null }]
		});
		const api = await signedIn(adminWithTwoFactor());
		const params = (code: string) => ({ params: { path: { code } } });
		const { teamA: team_a, teamB: team_b } = disputed;
		const body = { ...newMatch({ team_a, team_b }), reason: 'The sheet shows other scores.' };
		const settled = await api.open.POST('/api/v1/matches/{code}/dispute-correction', {
			...params(disputed.code),
			body
		});
		const restored = await api.open.POST('/api/v1/matches/{code}/void-dispute/resolve', {
			...params(voided.code),
			body: { outcome: 'restored', reason: 'It was played.' }
		});
		const labels = [settled, restored].map(({ data }) => mockStore.matchByCode(data!.code));
		expect(labels.map((match) => match?.eventLabel)).toEqual(['Final', 'Semifinal']);
	});
});

describe('void_results_file', () => {
	it('voids every match in parts, and tells each player when it has finished', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const matches = ['1', '2', '3'].map((n) => leagueMatch(`AAAAAAAAAA${n}`));
		matches[2].status = 'voided';
		leagueUpload(FILE, matches);
		expect((await readVoid(api)).response.status).toBe(404);
		const started = await voidFile(api);
		expect(started.response.status).toBe(202);
		expect(started.data).toEqual({
			results_file: FILE,
			status: 'running',
			total: 3,
			voided: 0,
			already_voided: 0,
			refused: 0,
			corrected_matches: [],
			created_at: DURING.toISOString(),
			finished_at: null
		});
		expect((await readVoid(api)).data).toMatchObject({ status: 'running', voided: 2 });
		const told = () =>
			(mockStore.state.notifications ?? []).filter((n) => n.kind === 'match_voided').length;
		const before = told();
		expect((await readVoid(api)).data).toMatchObject({
			status: 'finished',
			voided: 2,
			already_voided: 1,
			refused: 0,
			finished_at: DURING.toISOString()
		});
		expect(told()).toBeGreaterThan(before);
		expect(matches.map((m) => statusOf(m.code))).toEqual(['voided', 'voided', 'voided']);
	});

	it('checks the reason, then the step, then the file, the window and a running void', async () => {
		const api = await signedIn(adminWithTwoFactor());
		leagueUpload(FILE, [leagueMatch('AAAAAAAAAA1'), leagueMatch('AAAAAAAAAA2')]);
		mockStore.ageSteps();
		expect((await voidFile(api, ' ', 'F-NONE')).response.status).toBe(422);
		const stale = await voidFile(api, 'x', 'F-NONE');
		expect(stale.response.status).toBe(403);
		expect(stale.error).toMatchObject({ code: 'reauthentication_required' });
		const fresh = await signedIn(ORGANIZER_EMAIL);
		expect((await voidFile(fresh, 'x', 'F-NONE')).response.status).toBe(404);
		vi.setSystemTime(DAY_AFTER);
		const late = await signedIn(ORGANIZER_EMAIL);
		expect((await voidFile(late)).error).toMatchObject({ code: 'change_window_closed' });
		vi.setSystemTime(LAST_DAY);
		const again = await signedIn(ORGANIZER_EMAIL);
		expect((await voidFile(again)).response.status).toBe(202);
		const second = await voidFile(again);
		expect(second.response.status).toBe(409);
		expect(second.error).toMatchObject({ code: 'conflict' });
	});

	it('voids only what waits for confirmation in the trial', async () => {
		const api = await signedIn(adminWithTwoFactor());
		inTrial(ORGANIZER_EMAIL);
		const pending = leagueMatch('AAAAAAAAAA1', { status: 'pending', trial: true });
		const confirmed = leagueMatch('AAAAAAAAAA2', { trial: true });
		leagueUpload(FILE, [pending, confirmed]);
		expect((await voidFile(api)).response.status).toBe(202);
		await readVoid(api);
		expect((await readVoid(api)).data).toMatchObject({ voided: 1, refused: 1 });
		expect([statusOf(pending.code), statusOf(confirmed.code)]).toEqual(['voided', 'confirmed']);
	});

	it('leaves a disputed match its member played in, and settles any other', async () => {
		const api = await signedIn(tamsinAsMember());
		const own = leagueMatch('AAAAAAAAAA1', {
			status: 'disputed',
			teamA: [codeOf('tamsin'), codeOf('oren')]
		});
		const other = leagueMatch('AAAAAAAAAA2', { status: 'disputed' });
		leagueUpload(FILE, [own, other]);
		await voidFile(api);
		await readVoid(api);
		expect((await readVoid(api)).data).toMatchObject({ voided: 1, refused: 1 });
		expect(statusOf(own.code)).toBe('disputed');
		expect(mockStore.matchByCode(other.code)).toMatchObject({
			status: 'voided',
			settledDispute: true
		});
	});

	it('stops a file still being checked, which then fails as voided', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const matches = [leagueMatch('AAAAAAAAAA1'), leagueMatch('AAAAAAAAAA2')];
		leagueUpload(FILE, matches, { reads: 0 });
		await listFiles(api);
		expect((await voidFile(api)).data).toMatchObject({ total: 1 });
		expect((await listFiles(api)).data?.items[0]).toMatchObject({
			status: 'failed',
			error: 'voided',
			recorded: 1
		});
		expect(mockStore.matchByCode(matches[1].code)).toBeUndefined();
	});

	it('lists the newest match that took the place of a voided one and still stands', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const old = leagueMatch('AAAAAAAAAA1', { status: 'voided' });
		const between = leagueMatch('AAAAAAAAAA2', { status: 'voided', corrects: old.code });
		const newest = leagueMatch('AAAAAAAAAA3', { corrects: between.code });
		const gone = leagueMatch('AAAAAAAAAA4', { status: 'voided' });
		leagueMatch('AAAAAAAAAA5', { status: 'voided', corrects: gone.code });
		leagueUpload(FILE, [old, gone]);
		await voidFile(api);
		expect((await readVoid(api)).data?.corrected_matches).toEqual([newest.code]);
	});

	it('is a 404 for anyone who may not manage the Event, for the state too', async () => {
		leagueUpload(FILE, []);
		mockStore.turnOnTwoFactor(VERIFIED_EMAIL);
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await voidFile(api)).response.status).toBe(404);
		expect((await readVoid(api)).response.status).toBe(404);
	});
});
