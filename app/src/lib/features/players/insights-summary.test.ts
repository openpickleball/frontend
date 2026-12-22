import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import type { MatchFormat } from '#lib/domain/index.js';
import { InsightsSummaryView } from './insights-summary.svelte.js';
import type { InsightsSummary } from './types.js';

// Made-up codes and figures.
const PLAYER_A = 'P-AAAA-AAAA';
const PLAYER_B = 'P-BBBB-BBBB';

const summary = (format: MatchFormat, won = 1): InsightsSummary => ({
	format,
	matches: [],
	closeGames: { state: 'sparse', minimum: 5, needed: 4, won, lost: 0, share: null },
	points: { state: 'sparse', minimum: 5, needed: 4, won: 11, lost: 9, share: null },
	streaks: {
		state: 'empty',
		minimum: 3,
		needed: 3,
		currentResult: null,
		currentLength: 0,
		bestWin: 0
	},
	variety: { state: 'empty', minimum: 3, needed: 3, partners: 0, opponents: 0 }
});

/** A fetch whose calls the test settles by hand, in any order. */
function held() {
	const calls: {
		format: MatchFormat;
		resolve: (value: InsightsSummary) => void;
		reject: (error: unknown) => void;
	}[] = [];
	const fetch = (format: MatchFormat) =>
		new Promise<InsightsSummary>((resolve, reject) => {
			calls.push({ format, resolve, reject });
		});
	return { calls, fetch };
}

describe('InsightsSummaryView', () => {
	it('is idle until it is loaded, then loading, then ready', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		expect(view.status).toBe('idle');
		const loading = view.load(PLAYER_A, 'singles');
		expect(view.status).toBe('loading');
		expect(calls[0].format).toBe('singles');
		calls[0].resolve(summary('singles'));
		await expect(loading).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.summary).toEqual(summary('singles'));
	});

	it('asks for nothing without a player, and clears what it had', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		const loading = view.load(PLAYER_A, 'doubles');
		calls[0].resolve(summary('doubles'));
		await loading;
		await view.load(null, 'doubles');
		expect(view.status).toBe('idle');
		expect(view.summary).toBeNull();
		await expect(view.retry()).resolves.toBe(false);
		expect(calls).toHaveLength(1);
	});

	it('asks once per format, and shows a kept answer at once', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		const doubles = view.load(PLAYER_A, 'doubles');
		calls[0].resolve(summary('doubles'));
		await doubles;
		const singles = view.load(PLAYER_A, 'singles');
		expect(view.status).toBe('loading');
		expect(view.summary).toBeNull();
		calls[1].resolve(summary('singles'));
		await singles;
		void view.load(PLAYER_A, 'doubles');
		expect(view.status).toBe('ready');
		expect(view.summary?.format).toBe('doubles');
		expect(calls).toHaveLength(2);
	});

	it('never shows a late answer under the other format, and keeps it for its own', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		const doubles = view.load(PLAYER_A, 'doubles');
		const singles = view.load(PLAYER_A, 'singles');
		calls[0].resolve(summary('doubles'));
		await expect(doubles).resolves.toBe(false);
		expect(view.status).toBe('loading');
		calls[1].resolve(summary('singles'));
		await singles;
		expect(view.summary?.format).toBe('singles');
		void view.load(PLAYER_A, 'doubles');
		expect(view.summary?.format).toBe('doubles');
		expect(calls).toHaveLength(2);
	});

	it('waits for a read that is still out instead of asking again', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		void view.load(PLAYER_A, 'doubles');
		void view.load(PLAYER_A, 'singles');
		view.cancel();
		const again = view.load(PLAYER_A, 'doubles');
		calls[0].resolve(summary('doubles'));
		await expect(again).resolves.toBe(true);
		expect(view.summary?.format).toBe('doubles');
		expect(calls).toHaveLength(2);
	});

	it.each([
		[new AppError({ kind: 'network', status: 0, code: 'x', message: 'x', fields: {} }), 'network'],
		[new Error('bad json'), 'server']
	])('keeps why it failed: %s', async (error, kind) => {
		const view = new InsightsSummaryView(async () => {
			throw error;
		});
		await expect(view.load(PLAYER_A, 'doubles')).resolves.toBe(true);
		expect(view.status).toBe('error');
		expect(view.errorKind).toBe(kind);
	});

	it('does not keep a failure: retry() and a later pick both ask again', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		const loading = view.load(PLAYER_A, 'doubles');
		calls[0].reject(new Error('down'));
		await loading;
		const again = view.retry();
		expect(view.status).toBe('loading');
		expect(view.errorKind).toBeNull();
		calls[1].reject(new Error('down'));
		await expect(again).resolves.toBe(true);
		expect(view.status).toBe('error');
		const later = view.load(PLAYER_A, 'doubles');
		calls[2].resolve(summary('doubles'));
		await later;
		expect(view.status).toBe('ready');
	});

	it('drops a late answer and a late failure for another player', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		const first = view.load(PLAYER_A, 'doubles');
		const other = view.load(PLAYER_A, 'singles');
		const last = view.load(PLAYER_B, 'doubles');
		calls[0].resolve(summary('doubles', 1));
		calls[1].reject(new Error('late'));
		await expect(first).resolves.toBe(false);
		await expect(other).resolves.toBe(false);
		expect(view.status).toBe('loading');
		calls[2].resolve(summary('doubles', 3));
		await last;
		expect(view.summary).toEqual(summary('doubles', 3));
		// Nothing of the first player's is kept.
		void view.load(PLAYER_B, 'singles');
		expect(calls).toHaveLength(4);
	});

	it('drops an answer that lands after cancel()', async () => {
		const { calls, fetch } = held();
		const view = new InsightsSummaryView(fetch);
		const loading = view.load(PLAYER_A, 'doubles');
		view.cancel();
		calls[0].resolve(summary('doubles'));
		await expect(loading).resolves.toBe(false);
		expect(view.summary).toBeNull();
	});
});
