import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { PREDICTION_RESULTS } from '#lib/mocks/predictions.js';
import { PredictionResultsView } from './prediction-results.svelte.js';
import { toPredictionResults } from './predictions.js';
import { fetchPredictionResults } from './services.js';
import type { PredictionResults } from './types.js';

useMockApi();

const RESULTS = toPredictionResults(PREDICTION_RESULTS);
const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

describe('fetchPredictionResults', () => {
	let api: Api;

	beforeEach(async () => {
		api = cookieJarApi();
		await api.initCsrf();
	});

	it('reads the published table', async () => {
		await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
			params: allauthParams,
			body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
		});
		expect(await fetchPredictionResults({ api })).toEqual(RESULTS);
	});

	it('throws an AppError for a 401 and a 500', async () => {
		await expect(fetchPredictionResults({ api })).rejects.toMatchObject({
			kind: 'unauthenticated'
		});
		server.use(
			http.get('*/api/v1/insights/predictions', () => new HttpResponse(null, { status: 500 }))
		);
		await expect(fetchPredictionResults({ api })).rejects.toMatchObject({ kind: 'server' });
	});
});

describe('PredictionResultsView', () => {
	it('loads the results', async () => {
		const view = new PredictionResultsView(async () => RESULTS);
		expect(view.status).toBe('loading');
		await expect(view.load()).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.results).toEqual(RESULTS);
		expect(view.errorKind).toBeNull();
	});

	it('keeps why it failed, and loads again on retry()', async () => {
		let calls = 0;
		const view = new PredictionResultsView(async () => {
			if (++calls === 1) throw failure('network');
			return RESULTS;
		});
		await view.load();
		expect(view.status).toBe('error');
		expect(view.errorKind).toBe('network');
		await expect(view.retry()).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.errorKind).toBeNull();
	});

	it('takes a failure that is not an AppError as one on our side', async () => {
		const view = new PredictionResultsView(async () => {
			throw new Error('bad json');
		});
		await view.load();
		expect(view.errorKind).toBe('server');
	});

	it('lets a newer load win over a late answer and a late failure', async () => {
		const waiting: PromiseWithResolvers<PredictionResults>[] = [];
		const view = new PredictionResultsView(() => {
			const next = Promise.withResolvers<PredictionResults>();
			waiting.push(next);
			return next.promise;
		});
		const loads = [view.load(), view.load(), view.load()];
		waiting[2].resolve(RESULTS);
		await expect(loads[2]).resolves.toBe(true);
		waiting[0].resolve({ ...RESULTS, matchesCount: 1 });
		waiting[1].reject(failure());
		await expect(loads[0]).resolves.toBe(false);
		await expect(loads[1]).resolves.toBe(false);
		expect(view.status).toBe('ready');
		expect(view.results?.matchesCount).toBe(285);
	});

	it('drops an answer that lands after cancel()', async () => {
		const answer = Promise.withResolvers<PredictionResults>();
		const view = new PredictionResultsView(() => answer.promise);
		const loading = view.load();
		view.cancel();
		answer.resolve(RESULTS);
		await expect(loading).resolves.toBe(false);
		expect(view.results).toBeNull();
	});
});
