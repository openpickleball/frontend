import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { MilestonesView, fetchMyMilestones } from './milestones-view.svelte.js';
import { MILESTONES } from './milestones-testing.js';

useMockApi();

const PATH = '*/api/v1/me/insights/milestones';

describe('fetchMyMilestones', () => {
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

	const answer = (body: object) => server.use(http.get(PATH, () => HttpResponse.json(body)));

	it('maps the answer as sent, in the order sent', async () => {
		answer({
			state: 'ready',
			minimum: 1,
			needed: 0,
			reached: [
				{ kind: 'win_streak', target: 3, reached_on: '2026-11-08' },
				{ kind: 'matches', target: 1, reached_on: '2026-11-01' }
			],
			upcoming: [
				// Not what the two numbers add up to, to show that nothing is worked out.
				{ kind: 'partners', target: 5, count: 1, needed: 3 },
				{ kind: 'matches', target: 10, count: 4, needed: 6 }
			]
		});
		await expect(fetchMyMilestones({ api })).resolves.toEqual({
			state: 'ready',
			minimum: 1,
			needed: 0,
			reached: [
				{ kind: 'win_streak', target: 3, reachedOn: '2026-11-08' },
				{ kind: 'matches', target: 1, reachedOn: '2026-11-01' }
			],
			upcoming: [
				{ kind: 'partners', target: 5, count: 1, needed: 3 },
				{ kind: 'matches', target: 10, count: 4, needed: 6 }
			]
		});
	});

	it('drops a kind the app has no words for, from both lists', async () => {
		answer({
			state: 'ready',
			minimum: 1,
			needed: 0,
			reached: [
				{ kind: 'toString', target: 3, reached_on: '2026-11-08' },
				{ kind: 'matches', target: 1, reached_on: '2026-11-01' }
			],
			upcoming: [
				{ kind: 'courts', target: 5, count: 1, needed: 4 },
				{ kind: 'matches', target: 10, count: 4, needed: 6 }
			]
		});
		const milestones = await fetchMyMilestones({ api });
		expect(milestones?.reached.map((one) => one.kind)).toEqual(['matches']);
		expect(milestones?.upcoming.map((one) => one.kind)).toEqual(['matches']);
	});

	const failWith = (status: number) =>
		server.use(
			http.get(PATH, () =>
				HttpResponse.json({ code: 'failed', message: 'Failed.', errors: [] }, { status })
			)
		);

	it('gives null on a 404, from a backend without the operation', async () => {
		failWith(404);
		await expect(fetchMyMilestones({ api })).resolves.toBeNull();
	});

	it('throws an AppError on a 500', async () => {
		failWith(500);
		await expect(fetchMyMilestones({ api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('MilestonesView', () => {
	it('shows only the answer of the newest load', async () => {
		const answers: ((value: typeof MILESTONES | null) => void)[] = [];
		const view = new MilestonesView(() => new Promise((resolve) => answers.push(resolve)));
		expect(view.status).toBe('idle');
		const first = view.load('P-AAAA-AAAA');
		const second = view.load('P-BBBB-BBBB');
		answers[1](MILESTONES);
		await expect(second).resolves.toBe(true);
		answers[0](null);
		await expect(first).resolves.toBe(false);
		expect(view.status).toBe('ready');
		expect(view.answer).toEqual(MILESTONES);
	});
});
