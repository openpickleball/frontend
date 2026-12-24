import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import {
	EventRecapOffer,
	EventRecapView,
	MonthRecapOffer,
	MonthRecapView
} from './recap-view.svelte.js';
import { eventOf, monthOf, sparseEventOf, sparseMonthOf } from './season-recap-testing.js';
import type { EventRecap } from './types.js';

// What a month and an event add to the season recap's view and offer. Made-up codes and counts.
const PLAYER_A = 'P-AAAA-AAAA';
const PLAYER_B = 'P-BBBB-BBBB';
const [ONE, TWO] = ['E-AAAA-AAAA', 'E-BBBB-BBBB'];
const DOWN = new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} });

/** An event's fetch whose calls the test settles by hand, in any order. */
function held() {
	const calls: { code: string; resolve: (value: EventRecap | null) => void }[] = [];
	const fetch = (code: string) =>
		new Promise<EventRecap | null>((resolve) => void calls.push({ code, resolve }));
	return { calls, fetch };
}

describe('MonthRecapView', () => {
	it('loads the month asked for', async () => {
		const asked: [number, number][] = [];
		const view = new MonthRecapView(async (year, month) => {
			asked.push([year, month]);
			return monthOf({ year, month });
		});
		await view.load(PLAYER_A, '2026-09');
		expect(asked).toEqual([[2026, 9]]);
		expect(view.status).toBe('ready');
		expect(view.recap).toEqual(monthOf());
	});
});

describe('EventRecapView', () => {
	it('is missing, and not failed, when there is no recap', async () => {
		const view = new EventRecapView(async () => null);
		await expect(view.load(PLAYER_A, ONE)).resolves.toBe(true);
		expect(view.status).toBe('missing');
		expect(view.recap).toBeNull();
		expect(view.errorKind).toBeNull();
	});

	it('drops a late answer for another event or account, and one after cancel()', async () => {
		const { calls, fetch } = held();
		const view = new EventRecapView(fetch);
		const loads = [view.load(PLAYER_A, ONE), view.load(PLAYER_A, TWO), view.load(PLAYER_B, TWO)];
		calls[2].resolve(eventOf({ matchesPlayed: 9 }));
		calls[0].resolve(null);
		calls[1].resolve(eventOf());
		await expect(Promise.all(loads)).resolves.toEqual([false, false, true]);
		expect(view.recap?.matchesPlayed).toBe(9);

		const last = view.load(PLAYER_B, ONE);
		view.cancel();
		calls[3].resolve(eventOf());
		await expect(last).resolves.toBe(false);
		expect(view.recap).toBeNull();
	});
});

describe('MonthRecapOffer', () => {
	const offerOf = (answers: Record<string, ReturnType<typeof monthOf>>) => {
		const asked: string[] = [];
		const offer = new MonthRecapOffer(async (year, month) => {
			asked.push(`${year}-${month}`);
			const answer = answers[`${year}-${month}`];
			if (!answer) throw DOWN;
			return answer;
		});
		return { asked, offer };
	};

	it.each([
		['this month, with one read', { '2027-1': monthOf(), '2026-12': monthOf() }, '2027-01', 1],
		['last month', { '2027-1': sparseMonthOf(2), '2026-12': monthOf() }, '2026-12', 2],
		['none', { '2027-1': sparseMonthOf(2), '2026-12': sparseMonthOf(0) }, null, 2],
		['none after a failure', { '2026-12': monthOf() }, null, 1]
	])('is %s', async (_, answers, found, reads) => {
		const { asked, offer } = offerOf(answers);
		await offer.load(PLAYER_A, ['2027-01', '2026-12']);
		expect(offer.found).toBe(found);
		expect(asked).toHaveLength(reads);
	});
});

describe('EventRecapOffer', () => {
	it.each([
		['ready', eventOf(), ONE],
		['sparse', sparseEventOf(), null],
		['missing', null, null]
	])('for a recap that is %s', async (_, answer, found) => {
		const offer = new EventRecapOffer(async () => answer);
		await offer.load(PLAYER_A, [ONE]);
		expect(offer.found).toBe(found);
	});

	it('is nothing after a failure', async () => {
		const offer = new EventRecapOffer(async () => {
			throw DOWN;
		});
		await offer.load(PLAYER_A, [ONE]);
		expect(offer.found).toBeNull();
	});
});
