import { describe, expect, it } from 'vitest';
import { placeWords, stripRuns } from './strip.js';

describe('stripRuns', () => {
	it('gives each mark the band halfway to its neighbours and joins equal keys', () => {
		const runs = stripRuns(
			[
				{ x: 0, key: 'a', segment: 0 },
				{ x: 10, key: 'a', segment: 0 },
				{ x: 30, key: 'b', segment: 0 },
				{ x: 50, key: 'b', segment: 0 }
			],
			0,
			50
		);
		expect(runs).toEqual([
			{ key: 'a', from: 0, to: 20, first: 0, last: 1 },
			{ key: 'b', from: 20, to: 50, first: 2, last: 3 }
		]);
	});

	it('stretches one mark across the plot', () => {
		expect(stripRuns([{ x: 10, key: 'a', segment: 0 }], 10, 90)).toEqual([
			{ key: 'a', from: 10, to: 90, first: 0, last: 0 }
		]);
	});

	it('never joins marks from different segments', () => {
		const runs = stripRuns(
			[
				{ x: 0, key: 'a', segment: 0 },
				{ x: 20, key: 'a', segment: 1 }
			],
			0,
			20
		);
		expect(runs.map((run) => [run.from, run.to])).toEqual([
			[0, 10],
			[10, 20]
		]);
	});

	it('gives nothing for no marks', () => {
		expect(stripRuns([], 0, 100)).toEqual([]);
	});
});

describe('placeWords', () => {
	it('puts each word under its run start', () => {
		expect(placeWords([{ from: 0 }, { from: 100 }], ['New', 'Building'], 300)).toEqual([
			{ x: 0, anchor: 'start' },
			{ x: 100, anchor: 'start' }
		]);
	});

	it('ends the last word at the right edge when it would not fit', () => {
		expect(placeWords([{ from: 0 }, { from: 280 }], ['New', 'Reliable'], 300)).toEqual([
			{ x: 0, anchor: 'start' },
			{ x: 300, anchor: 'end' }
		]);
	});

	it('leaves out a word that would touch the one before it', () => {
		expect(
			placeWords([{ from: 0 }, { from: 30 }, { from: 200 }], ['Building', 'New', 'Reliable'], 400)
		).toEqual([{ x: 0, anchor: 'start' }, null, { x: 200, anchor: 'start' }]);
	});
});
