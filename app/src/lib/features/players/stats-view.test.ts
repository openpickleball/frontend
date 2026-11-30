import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { PlayerStatsView, type StatsFetcher } from './stats.svelte.js';
import type { PlayerStats, ProfileSection } from './types.js';

const CODE_A = buildCode('player', '4RWN8TQ');
const CODE_B = buildCode('player', '9HJD3XK');

function stats(played: number): PlayerStats {
	return {
		demonstration: true,
		formats: [
			{
				format: 'singles',
				matchesPlayed: played,
				wins: 1,
				losses: 0,
				gamesPlayed: 2,
				pointsWon: 22,
				pointsLost: 15,
				averagePointsWonPerGame: 11,
				averagePointsLostPerGame: 7.5,
				pointsWonPercentage: 59.459,
				averagePartnerRating: null,
				averagePartnerReliability: null,
				averageOpponentRating: null,
				averageOpponentReliability: null,
				demonstration: true
			}
		]
	};
}

const failure = (kind: AppError['kind'] = 'server') =>
	new AppError({ kind, status: 500, code: 'x', message: 'x', fields: {} });

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((yes) => {
		resolve = yes;
	});
	return { promise, resolve };
}

describe('PlayerStatsView', () => {
	it('loads the stats for a code', async () => {
		const asked: string[] = [];
		const view = new PlayerStatsView(async (code) => {
			asked.push(code);
			return stats(3);
		});
		expect(view.status).toBe('idle');
		const loading = view.load(CODE_A);
		expect(view.status).toBe('loading');
		await expect(loading).resolves.toBe(true);
		expect(asked).toEqual([CODE_A]);
		expect(view.status).toBe('ready');
		expect(view.stats?.formats[0].matchesPlayed).toBe(3);
		expect(view.errorKind).toBeNull();
	});

	it('is hidden, with no stats and no error, on a 404', async () => {
		const view = new PlayerStatsView(async () => null);
		await view.load(CODE_A);
		expect(view.status).toBe('hidden');
		expect(view.stats).toBeNull();
		expect(view.errorKind).toBeNull();
	});

	it('keeps why it failed', async () => {
		const view = new PlayerStatsView(async () => {
			throw failure('network');
		});
		await expect(view.load(CODE_A)).resolves.toBe(true);
		expect(view.status).toBe('error');
		expect(view.errorKind).toBe('network');
	});

	it('takes a failure that is not an AppError as one on our side', async () => {
		const view = new PlayerStatsView(async () => {
			throw new Error('bad json');
		});
		await view.load(CODE_A);
		expect(view.errorKind).toBe('server');
	});

	it('drops a late answer for an earlier code', async () => {
		const first = deferred<PlayerStats | null>();
		const view = new PlayerStatsView((code) =>
			code === CODE_A ? first.promise : Promise.resolve(stats(9))
		);
		const old = view.load(CODE_A);
		await view.load(CODE_B);
		first.resolve(stats(1));
		await expect(old).resolves.toBe(false);
		expect(view.stats?.formats[0].matchesPlayed).toBe(9);
		expect(view.status).toBe('ready');
	});

	it('drops a late failure for an earlier code', async () => {
		let reject!: (error: unknown) => void;
		const view = new PlayerStatsView((code) =>
			code === CODE_A
				? new Promise((_, no) => {
						reject = no;
					})
				: Promise.resolve(stats(9))
		);
		const old = view.load(CODE_A);
		await view.load(CODE_B);
		reject(failure());
		await expect(old).resolves.toBe(false);
		expect(view.status).toBe('ready');
	});

	it('drops an answer that lands after cancel()', async () => {
		const answer = deferred<PlayerStats | null>();
		const view = new PlayerStatsView(() => answer.promise);
		const loading = view.load(CODE_A);
		view.cancel();
		answer.resolve(stats(1));
		await expect(loading).resolves.toBe(false);
		expect(view.stats).toBeNull();
	});

	it('loads the same code again on retry()', async () => {
		let calls = 0;
		const view = new PlayerStatsView(async () => {
			calls++;
			if (calls === 1) throw failure();
			return stats(2);
		});
		await view.load(CODE_A);
		expect(view.status).toBe('error');
		await expect(view.retry()).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.errorKind).toBeNull();
		expect(calls).toBe(2);
	});

	it('clears the stats for null, and retry() then loads nothing', async () => {
		let calls = 0;
		const view = new PlayerStatsView(async () => {
			calls++;
			return stats(2);
		});
		await view.load(CODE_A);
		await view.load(null);
		expect(view.status).toBe('idle');
		expect(view.stats).toBeNull();
		await expect(view.retry()).resolves.toBe(false);
		expect(calls).toBe(1);
	});

	it('fits a profile section', () => {
		const section: ProfileSection = new PlayerStatsView((async () => null) satisfies StatsFetcher);
		expect(typeof section.load).toBe('function');
	});
});
