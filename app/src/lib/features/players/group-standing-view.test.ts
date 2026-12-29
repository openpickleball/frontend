import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { BOTH } from './group-standing-testing.js';
import { GroupStandingView, fetchMyGroupStanding } from './group-standing-view.svelte.js';
import type { GroupStandings } from './types.js';

useMockApi();

const PATH = '*/api/v1/me/insights/group-standing';

let api: Api;

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
});

describe('fetchMyGroupStanding', () => {
	it('asks for the format, and maps the answer as sent', async () => {
		let asked = '';
		server.use(
			http.get(PATH, ({ request }) => {
				const { pathname, search } = new URL(request.url);
				asked = pathname + search;
				return HttpResponse.json({
					rating_format: 'singles',
					age: { standing: 'top_25', group: '33 to 71', released_on: '2026-11-01', reason: null },
					division: { standing: null, group: null, released_on: null, reason: 'detail_hidden' },
					demonstration: true
				});
			})
		);
		await expect(fetchMyGroupStanding('singles', { api })).resolves.toEqual({
			format: 'singles',
			age: { standing: 'top_25', group: '33 to 71', releasedOn: '2026-11-01', reason: null },
			division: { standing: null, group: null, releasedOn: null, reason: 'detail_hidden' },
			demonstration: true
		});
		expect(asked).toBe('/api/v1/me/insights/group-standing?rating_format=singles');
	});

	it('is null on a 404, and throws an AppError for anything else', async () => {
		const answer = (status: number) => {
			server.use(
				http.get(PATH, () =>
					HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
				)
			);
			return fetchMyGroupStanding('doubles', { api });
		};
		await expect(answer(404)).resolves.toBeNull();
		await expect(answer(500)).rejects.toBeInstanceOf(AppError);
	});
});

describe('GroupStandingView', () => {
	it('reads each format once for one player', async () => {
		const asked: string[] = [];
		const view = new GroupStandingView(async (format) => {
			asked.push(format);
			return { ...BOTH, format };
		});
		for (const format of ['doubles', 'singles', 'doubles'] as const) {
			await view.load('P-AAAA-AAAA', format);
			expect(view.answer?.format).toBe(format);
		}
		expect(asked).toEqual(['doubles', 'singles']);
	});

	/** A view whose answers come only when the test gives them, in the order asked. */
	function held() {
		const waiting: { format: MatchFormat; give: (answer: GroupStandings) => void }[] = [];
		const view = new GroupStandingView(
			(format) => new Promise((resolve) => waiting.push({ format, give: resolve }))
		);
		return { view, waiting };
	}

	it('changes nothing with a late answer for another format', async () => {
		const { view, waiting } = held();
		const first = view.load('P-AAAA-AAAA', 'doubles');
		const second = view.load('P-AAAA-AAAA', 'singles');
		waiting[0].give(BOTH);
		await expect(first).resolves.toBe(false);
		expect(view.status).toBe('loading');
		expect(view.answer).toBeNull();
		waiting[1].give({ ...BOTH, format: 'singles' });
		await expect(second).resolves.toBe(true);
		expect(view.answer?.format).toBe('singles');
	});

	it('drops the answer, and a late one, when the player changes or goes', async () => {
		const { view, waiting } = held();
		const first = view.load('P-AAAA-AAAA', 'doubles');
		waiting[0].give(BOTH);
		await first;
		expect(view.answer).toEqual(BOTH);
		const late = view.load('P-AAAA-AAAA', 'singles');
		const other = view.load('P-BBBB-BBBB', 'doubles');
		expect(view.answer).toBeNull();
		waiting[1].give({ ...BOTH, format: 'singles' });
		await expect(late).resolves.toBe(false);
		expect(view.answer).toBeNull();
		// The other player's own read, not the first one's answer.
		expect(waiting.map((read) => read.format)).toEqual(['doubles', 'singles', 'doubles']);
		await view.load(null, 'doubles');
		waiting[2].give(BOTH);
		await expect(other).resolves.toBe(false);
		expect(view.status).toBe('idle');
		expect(view.answer).toBeNull();
	});
});
