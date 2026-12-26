import { describe, expect, it } from 'vitest';
import { PREDICTION_RESULTS } from '#lib/mocks/predictions.js';
import {
	LIVE_COLUMNS,
	UPSET_COLUMNS,
	hiddenBars,
	hiddenDots,
	liveNote,
	liveRows,
	liveState,
	liveSummary,
	liveUnlock,
	ratedGroups,
	toLivePredictions,
	upsetBars,
	upsetSummary
} from './live-predictions.js';
import type { LiveChart, LiveGroup, PredictionResultsOut } from './types.js';

// The words, rows and mapping for "Predictions in OPEN's matches" (frontend#803). Made-up numbers.

const { live, upsets } = toLivePredictions(PREDICTION_RESULTS) as Record<string, LiveChart>;
const sent = PREDICTION_RESULTS.live_predictions!;

const rated = (from: number, chance: number, rate: number, atLeast = 40): LiveGroup => ({
	chanceFrom: from,
	chanceTo: from + 0.1,
	predictedChance: chance,
	winRate: rate,
	matches: { atLeast, fewerThan: null }
});
const small = (from: number): LiveGroup => ({
	chanceFrom: from,
	chanceTo: from + 0.1,
	predictedChance: null,
	winRate: null,
	matches: { atLeast: null, fewerThan: 20 }
});
const mapped = (change: Partial<PredictionResultsOut>) =>
	toLivePredictions({ ...PREDICTION_RESULTS, ...change });

describe('toLivePredictions', () => {
	it('keeps every value as sent, and a group with no rate as null, never zero', () => {
		expect(live).toMatchObject({
			sparse: false,
			releasedOn: '2026-12-07',
			demonstration: true,
			engineVersion: '1.0.0',
			progress: null,
			matches: { atLeast: 460, fewerThan: null },
			method: sent.method
		});
		expect(live.groups).toHaveLength(10);
		expect(live.groups[0]).toEqual({
			chanceFrom: 0,
			chanceTo: 0.1,
			predictedChance: null,
			winRate: null,
			matches: { atLeast: null, fewerThan: 20 }
		});
		expect(live.groups[1]).toEqual({
			chanceFrom: 0.1,
			chanceTo: 0.2,
			predictedChance: 0.16,
			winRate: 0.2,
			matches: { atLeast: 20, fewerThan: null }
		});
		expect(upsets.groups).toHaveLength(5);
		expect(upsets.matches).toEqual({ atLeast: 450, fewerThan: null });
	});

	it('reads a null chart as null, each on its own', () => {
		expect(mapped({ live_predictions: null }).live).toBeNull();
		expect(mapped({ live_predictions: null }).upsets).toEqual(upsets);
		expect(mapped({ upset_rate: null }).upsets).toBeNull();
	});

	it('reads an answer from a backend without the two charts as null', () => {
		const older: Partial<PredictionResultsOut> = { ...PREDICTION_RESULTS };
		delete older.live_predictions;
		delete older.upset_rate;
		expect(toLivePredictions(older as PredictionResultsOut)).toEqual({ live: null, upsets: null });
	});

	it('reads a published chart with no groups as null, since it has nothing to show', () => {
		expect(mapped({ live_predictions: { ...sent, groups: [] } }).live).toBeNull();
	});

	it('keeps the progress of a sparse chart', () => {
		const { live } = mapped({
			live_predictions: {
				...sent,
				status: 'sparse',
				engine_version: null,
				parameters_version: null,
				matches: null,
				groups: [],
				progress: { so_far: { at_least: 30, fewer_than: null }, minimum: 200 }
			}
		});
		expect(live).toMatchObject({
			sparse: true,
			engineVersion: null,
			matches: null,
			progress: { soFar: { atLeast: 30, fewerThan: null }, minimum: 200 },
			groups: []
		});
	});

	it.each([
		['one rate and not the other', { win_rate: 0.2 }],
		['no rate for a group that is not small', { matches: { at_least: 40, fewer_than: null } }],
		['a count with neither value', { matches: { at_least: null, fewer_than: null } }]
	])('throws for %s', (_, change) => {
		expect(() =>
			mapped({ live_predictions: { ...sent, groups: [{ ...sent.groups[0], ...change }] } })
		).toThrow();
	});
});

describe('liveState', () => {
	it('is empty with no chart, sparse, or full', () => {
		expect(liveState(null)).toBe('empty');
		expect(liveState({ ...live, sparse: true })).toBe('sparse');
		expect(liveState(live)).toBe('full');
	});
});

describe('liveUnlock', () => {
	it('says a missing chart is not available, and nothing about too few matches', () => {
		expect(liveUnlock(null)).toEqual({ text: "This chart isn't available right now." });
	});

	it.each([
		[{ atLeast: 30, fewerThan: null }, 30],
		[{ atLeast: null, fewerThan: 20 }, null]
	])('gives the minimum and the progress as sent: %j', (soFar, atLeast) => {
		expect(liveUnlock({ ...live, sparse: true, progress: { soFar, minimum: 200 } })).toEqual({
			text: "There aren't enough predicted matches for this chart yet.",
			unlock: 'It needs 200 predicted matches.',
			progress: { atLeast }
		});
	});

	it('gives neither when none is sent', () => {
		expect(liveUnlock({ ...live, sparse: true, progress: null })).toEqual({
			text: "There aren't enough predicted matches for this chart yet."
		});
	});
});

describe('liveNote', () => {
	it('gives the count, the date and the engine version', () => {
		expect(liveNote(live)).toBe(
			'Based on 460 or more matches, as of 7 Dec 2026. Rating engine 1.0.0.'
		);
	});

	it('leaves the engine out only when none is sent', () => {
		expect(liveNote({ ...live, engineVersion: null })).toBe(
			'Based on 460 or more matches, as of 7 Dec 2026.'
		);
	});

	it('gives a sparse chart its date alone, and a missing one nothing', () => {
		expect(liveNote({ ...live, sparse: true, matches: null, engineVersion: null })).toBe(
			'As of 7 Dec 2026.'
		);
		expect(liveNote(null)).toBeUndefined();
	});
});

describe('hiddenDots', () => {
	it('says how many groups have no dot, with the limit as sent', () => {
		expect(hiddenDots(live.groups)).toBe(
			'2 of 10 groups have fewer than 20 matches, so they have no dot.'
		);
		expect(hiddenDots([small(0), rated(0.1, 0.15, 0.1)])).toBe(
			'1 of 2 groups has fewer than 20 matches, so it has no dot.'
		);
	});

	it('says nothing when every group has one', () => {
		expect(hiddenDots(ratedGroups(live.groups))).toBeUndefined();
	});
});

describe('hiddenBars', () => {
	it('says what the words beside a missing bar are, only when there is one', () => {
		expect(hiddenBars(upsets.groups)).toBe(
			'"Fewer than 20" is a number of matches, too few to show a percentage.'
		);
		expect(hiddenBars(ratedGroups(upsets.groups))).toBeUndefined();
	});
});

describe('liveSummary', () => {
	it('compares only the groups that have rates', () => {
		expect(liveSummary(live.groups)).toBe(
			'Teams won more often than predicted in 4 of 8 groups, less often in 3, and as often as predicted in 1.'
		);
	});

	it('says a poor result like any other', () => {
		expect(liveSummary([rated(0.1, 0.15, 0.9), rated(0.8, 0.85, 1)])).toBe(
			'Teams won more often than predicted in 2 of 2 groups.'
		);
		expect(liveSummary([rated(0.8, 0.85, 0)])).toBe(
			'Teams won less often than predicted in 1 of 1 group.'
		);
	});

	it('says so when no group has a rate', () => {
		expect(liveSummary([small(0), small(0.1)])).toBe('Every group has fewer than 20 matches.');
	});
});

describe('upsetSummary', () => {
	it('gives the lowest and the highest group with a rate', () => {
		expect(upsetSummary(upsets.groups)).toBe(
			'The underdog won 18% of matches when its chance was 10% to 20%, and 46% when it was 40% to 50%.'
		);
	});

	it('gives the one group there is, also at 0%', () => {
		expect(upsetSummary([small(0), rated(0.1, 0.16, 0)])).toBe(
			'The underdog won 0% of matches when its chance was 10% to 20%.'
		);
	});

	it('says so when no group has a rate', () => {
		expect(upsetSummary([small(0)])).toBe('Every group has fewer than 20 matches.');
	});
});

describe('upsetBars', () => {
	it('has a bar per rate, and words with no bar for a small group', () => {
		expect(upsetBars(upsets.groups).map(({ label, text, value }) => [label, text, value])).toEqual([
			['0% to 10%', 'Fewer than 20', null],
			['10% to 20%', '18%', 0.18],
			['20% to 30%', '22%', 0.22],
			['30% to 40%', '37%', 0.37],
			['40% to 50%', '46%', 0.46]
		]);
	});

	it('keeps a true 0% apart from a small group', () => {
		expect(upsetBars([rated(0, 0.05, 0)])[0]).toMatchObject({ text: '0%', value: 0 });
	});
});

describe('liveRows', () => {
	it('has every group in the order sent, a small one in words', () => {
		expect(LIVE_COLUMNS.map((column) => column.label)).toEqual([
			'Chance given',
			'Average chance',
			'Won',
			'Matches'
		]);
		expect(UPSET_COLUMNS.map((column) => column.label)).toEqual([
			'Chance given',
			'Average chance',
			'Upsets',
			'Matches'
		]);
		const rows = liveRows(live.groups).map((row) => row.cells);
		expect(rows).toHaveLength(10);
		expect(rows[0]).toEqual(['0% to 10%', 'Not shown', 'Not shown', 'Fewer than 20']);
		expect(rows[5]).toEqual(['50% to 60%', '55%', '52%', '110 or more']);
		expect(liveRows([rated(0, 0.05, 0)])[0].cells[2]).toBe('0%');
	});
});
