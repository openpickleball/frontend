import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { RecapOffer, SeasonRecapView } from './season-recap-view.svelte.js';
import { recapOf, sparseOf } from './season-recap-testing.js';
import type { SeasonRecap } from './types.js';

// Made-up codes and counts.
const PLAYER_A = 'P-AAAA-AAAA';
const PLAYER_B = 'P-BBBB-BBBB';
const OFFLINE = new AppError({ kind: 'network', status: 0, code: 'x', message: 'x', fields: {} });

/** A fetch whose calls the test settles by hand, in any order. */
function held() {
	const calls: {
		year: number;
		resolve: (value: SeasonRecap) => void;
		reject: (error: unknown) => void;
	}[] = [];
	const fetch = (year: number) =>
		new Promise<SeasonRecap>((resolve, reject) => void calls.push({ year, resolve, reject }));
	return { calls, fetch };
}

describe('SeasonRecapView', () => {
	it('is idle until it is loaded, then loading, then ready with the year asked for', async () => {
		const { calls, fetch } = held();
		const view = new SeasonRecapView(fetch);
		expect(view.status).toBe('idle');
		const loading = view.load(PLAYER_A, 2025);
		expect(view.status).toBe('loading');
		expect(calls.map(({ year }) => year)).toEqual([2025]);
		calls[0].resolve(recapOf({ year: 2025 }));
		await expect(loading).resolves.toBe(true);
		expect(view.status).toBe('ready');
		expect(view.recap).toEqual(recapOf({ year: 2025 }));
	});

	it('asks for nothing without a player, and clears what it had', async () => {
		const { calls, fetch } = held();
		const view = new SeasonRecapView(fetch);
		const loading = view.load(PLAYER_A, 2026);
		calls[0].resolve(recapOf());
		await loading;
		await view.load(null, 2026);
		expect(view.status).toBe('idle');
		expect(view.recap).toBeNull();
		await expect(view.retry()).resolves.toBe(false);
		expect(calls).toHaveLength(1);
	});

	it.each([
		[OFFLINE, 'network'],
		[new Error('bad json'), 'server']
	])('keeps why it failed: %s', async (error, kind) => {
		const view = new SeasonRecapView(async () => {
			throw error;
		});
		await expect(view.load(PLAYER_A, 2026)).resolves.toBe(true);
		expect(view.status).toBe('error');
		expect(view.errorKind).toBe(kind);
	});

	it('drops a late answer and a late failure for another year or account', async () => {
		const { calls, fetch } = held();
		const view = new SeasonRecapView(fetch);
		const first = view.load(PLAYER_A, 2026);
		const second = view.load(PLAYER_A, 2025);
		const last = view.load(PLAYER_B, 2025);
		calls[2].resolve(recapOf({ year: 2025, matchesPlayed: 9 }));
		await last;
		calls[0].resolve(recapOf());
		calls[1].reject(new Error('late'));
		await expect(first).resolves.toBe(false);
		await expect(second).resolves.toBe(false);
		expect(view.status).toBe('ready');
		expect(view.recap?.matchesPlayed).toBe(9);
	});

	it('never shows one year under another while the new one loads', async () => {
		const { calls, fetch } = held();
		const view = new SeasonRecapView(fetch);
		const loading = view.load(PLAYER_A, 2026);
		calls[0].resolve(recapOf());
		await loading;
		void view.load(PLAYER_A, 2025);
		expect(view.status).toBe('loading');
		expect(view.recap).toBeNull();
	});

	it('drops an answer that lands after cancel()', async () => {
		const { calls, fetch } = held();
		const view = new SeasonRecapView(fetch);
		const loading = view.load(PLAYER_A, 2026);
		view.cancel();
		calls[0].resolve(recapOf());
		await expect(loading).resolves.toBe(false);
		expect(view.recap).toBeNull();
	});

	it('loads the same year again on retry(), and a newer load wins over it', async () => {
		const { calls, fetch } = held();
		const view = new SeasonRecapView(fetch);
		const loading = view.load(PLAYER_A, 2025);
		calls[0].reject(new Error('down'));
		await loading;
		const again = view.retry();
		expect(view.status).toBe('loading');
		expect(view.errorKind).toBeNull();
		const newer = view.load(PLAYER_A, 2026);
		calls[2].resolve(recapOf());
		calls[1].resolve(recapOf({ year: 2025 }));
		await expect(again).resolves.toBe(false);
		await expect(newer).resolves.toBe(true);
		expect(calls.map(({ year }) => year)).toEqual([2025, 2025, 2026]);
		expect(view.recap?.year).toBe(2026);
	});
});

describe('RecapOffer', () => {
	/** Answers by year. A year with no answer fails. */
	function offerOf(answers: Record<number, SeasonRecap>) {
		const asked: number[] = [];
		const offer = new RecapOffer(async (year) => {
			asked.push(year);
			if (!answers[year]) throw OFFLINE;
			return answers[year];
		});
		return { asked, offer };
	}
	const [ready, sparse] = [recapOf(), sparseOf(3)];

	it('is this year when it is ready, with one read', async () => {
		const { asked, offer } = offerOf({ 2026: ready, 2025: ready });
		await offer.load(PLAYER_A, [2026, 2025]);
		expect(offer.year).toBe(2026);
		expect(asked).toEqual([2026]);
	});

	it('is last year when only that one is ready, with two reads', async () => {
		const { asked, offer } = offerOf({ 2026: sparse, 2025: ready });
		await offer.load(PLAYER_A, [2026, 2025]);
		expect(offer.year).toBe(2025);
		expect(asked).toEqual([2026, 2025]);
	});

	it.each([
		['neither is ready', { 2026: sparse, 2025: sparseOf(0) }, 2],
		['this year fails', { 2025: ready }, 1],
		['last year fails', { 2026: sparse }, 2]
	])('is nothing when %s', async (_, answers, reads) => {
		const { asked, offer } = offerOf(answers);
		await offer.load(PLAYER_A, [2026, 2025]);
		expect(offer.year).toBeNull();
		expect(asked).toHaveLength(reads);
	});

	it('asks for nothing without a player, and clears what it had', async () => {
		const { asked, offer } = offerOf({ 2026: ready });
		await offer.load(PLAYER_A, [2026, 2025]);
		await offer.load(null, [2026, 2025]);
		expect(offer.year).toBeNull();
		expect(asked).toHaveLength(1);
	});

	it('drops a late answer for another account, and asks no more for it', async () => {
		const { calls, fetch } = held();
		const offer = new RecapOffer(fetch);
		const first = offer.load(PLAYER_A, [2026, 2025]);
		const second = offer.load(PLAYER_B, [2026, 2025]);
		calls[0].resolve(sparse);
		await first;
		expect(calls).toHaveLength(2);
		calls[1].resolve(ready);
		await second;
		expect(offer.year).toBe(2026);
	});

	it('drops an answer that lands after cancel()', async () => {
		const { calls, fetch } = held();
		const offer = new RecapOffer(fetch);
		const loading = offer.load(PLAYER_A, [2026, 2025]);
		offer.cancel();
		calls[0].resolve(ready);
		await loading;
		expect(offer.year).toBeNull();
	});
});
