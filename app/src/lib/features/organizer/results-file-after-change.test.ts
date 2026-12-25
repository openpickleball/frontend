/**
 * Uploading a results file again after one of its matches was voided or corrected. The backend's
 * duplicate check skips voided matches, so the row is recorded once more. The upload page says so.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Api } from '#lib/api/index.js';
import { DUPLICATE_NOTES } from './copy.js';
import {
	DURING,
	LEAGUE,
	adminWithTwoFactor,
	codeOf,
	newMatch,
	signedIn
} from '#lib/mocks/event-matches-testing.js';
import { useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';

useMockApi();
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
});
afterEach(() => {
	vi.useRealTimers();
});

const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const ROW = `S,SIDEOUT,,2026-11-15,Oren Quill,${codeOf('oren')},,,Kit Ashdown,${codeOf('kit')},,,11,7,,,,,,,,`;

async function upload(api: Api) {
	const form = new FormData();
	form.set('file', new Blob([`${HEADER}\n${ROW}`]), 'results.csv');
	const sent = await api.open.POST('/api/v1/organizer/events/{code}/results-files', {
		params: { path: { code: LEAGUE } },
		body: { file: 'results.csv' },
		bodySerializer: () => form
	});
	const read = () =>
		api.open.GET('/api/v1/organizer/results-files/{code}', {
			params: { path: { code: sent.data!.code } }
		});
	await read();
	const [row] = (await read()).data!.rows;
	return { result: row.result, match: row.match! };
}

const change = {
	voided: (api: Api, code: string) =>
		api.open.POST('/api/v1/organizer/matches/{code}/void', {
			params: { path: { code } },
			body: { reason: 'Never played.' }
		}),
	corrected: (api: Api, code: string) =>
		api.open.POST('/api/v1/organizer/matches/{code}/correction', {
			params: { path: { code } },
			body: { ...newMatch(), reason: 'Wrong players.' }
		})
};

it('shows a row whose match stands as a duplicate', async () => {
	const api = await signedIn(adminWithTwoFactor());
	const first = await upload(api);
	expect(first.result).toBe('recorded');
	expect(await upload(api)).toEqual({ result: 'duplicate', match: first.match });
});

it.each(['voided', 'corrected'] as const)(
	'records a row again once its match was %s',
	async (how) => {
		const api = await signedIn(adminWithTwoFactor());
		const first = await upload(api);
		expect((await change[how](api, first.match)).response.status).toBe(200);
		const second = await upload(api);
		expect(second.result).toBe('recorded');
		expect(second.match).not.toBe(first.match);
		expect(mockStore.matchByCode(second.match)?.status).toBe('confirmed');
		// That match stands, so the row is a duplicate of it from now on.
		expect(await upload(api)).toEqual({ result: 'duplicate', match: second.match });
	}
);

it('is what the upload page warns about', () => {
	expect(DUPLICATE_NOTES).toContain(
		"A row whose match you corrected or voided here is recorded again. If you don't want that, take the row out first."
	);
});
