import { describe, expect, it } from 'vitest';
import { defaultChartFormat } from './rating-history-chart.js';
import type { RatingChange } from './types.js';

// Made-up changes, newest first as the backend sends them.
function change(
	format: RatingChange['format'],
	recordedAt: string,
	kind: RatingChange['kind'] = 'live_update'
): RatingChange {
	return {
		format,
		kind,
		value: 3,
		reliability: 50,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt,
		match: null,
		delta: null
	};
}

describe('defaultChartFormat opens on a format the player still has a rating in', () => {
	it('opens on Singles or Doubles when one is current, over a newer breakdown change', () => {
		expect(
			defaultChartFormat([
				change('mixed_doubles', '2026-11-17T09:00:00Z'),
				change('singles', '2026-11-10T09:00:00Z')
			])
		).toBe('singles');
	});

	it('picks the main format with the newer current change', () => {
		expect(
			defaultChartFormat([
				change('doubles', '2026-11-15T09:00:00Z'),
				change('singles', '2026-11-10T09:00:00Z')
			])
		).toBe('doubles');
	});

	it('skips a main format whose newest change removed its rating', () => {
		// Singles was removed by a recount; Doubles is still current.
		expect(
			defaultChartFormat([
				change('mixed_doubles', '2026-11-17T09:00:00Z'),
				change('singles', '2026-11-16T09:00:00Z', 'removed'),
				change('singles', '2026-11-12T09:00:00Z'),
				change('doubles', '2026-11-08T09:00:00Z')
			])
		).toBe('doubles');
	});

	it('opens on the newest current breakdown format when no main format is current', () => {
		// As the fixture player: Singles removed, mixed and women's doubles current.
		expect(
			defaultChartFormat([
				change('doubles_women', '2026-11-18T09:00:00Z', 'removed'),
				change('mixed_doubles', '2026-11-17T09:00:00Z'),
				change('singles', '2026-11-16T09:00:00Z', 'removed'),
				change('doubles_women', '2026-11-15T09:00:00Z'),
				change('singles', '2026-11-09T09:00:00Z')
			])
		).toBe('mixed_doubles');
	});

	it('falls back to the newest plotted change when every format was removed', () => {
		expect(
			defaultChartFormat([
				change('singles', '2026-11-18T09:00:00Z', 'removed'),
				change('mixed_doubles', '2026-11-17T09:00:00Z', 'removed'),
				change('mixed_doubles', '2026-11-12T09:00:00Z'),
				change('singles', '2026-11-09T09:00:00Z')
			])
		).toBe('mixed_doubles');
	});
});
