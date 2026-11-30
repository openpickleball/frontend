import { describe, expect, it } from 'vitest';
import { FormatChoice } from './format-choice.svelte.js';
import { formatStats } from './stats-testing.js';
import type { FormatStats, RatingChange, RatingFormat } from './types.js';

/** A made-up live update in `format`, recorded on day `day` of November 2026. */
function change(format: RatingFormat, day: number, kind: RatingChange['kind'] = 'live_update') {
	return {
		format,
		kind,
		value: 3.2,
		reliability: 50,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day, 9)).toISOString(),
		match: null,
		delta: null
	} satisfies RatingChange;
}

const stats = (...formats: RatingFormat[]): FormatStats[] =>
	formats.map((format) => formatStats({ format }));

function choice(
	sent: FormatStats[] | null,
	changes: RatingChange[],
	options?: { breakdown?: boolean }
) {
	return new FormatChoice(
		() => sent,
		() => changes,
		options
	);
}

describe('FormatChoice', () => {
	it('offers every format with stats or a plotted change, Singles and Doubles first', () => {
		const picked = choice(stats('mixed_doubles', 'doubles'), [
			change('doubles_women', 3),
			change('singles', 2)
		]);
		expect(picked.options).toEqual(['singles', 'doubles', 'mixed_doubles', 'doubles_women']);
	});

	it('offers only Singles and Doubles with the breakdown off', () => {
		const picked = choice(
			stats('mixed_doubles', 'doubles'),
			[change('doubles_women', 3), change('singles', 2)],
			{ breakdown: false }
		);
		expect(picked.options).toEqual(['singles', 'doubles']);
	});

	it('opens on the format the chart opens on', () => {
		// Singles or Doubles with the newer change wins, as the chart has it.
		const picked = choice(stats('singles', 'doubles'), [
			change('mixed_doubles', 9),
			change('doubles', 5),
			change('singles', 3)
		]);
		expect(picked.format).toBe('doubles');
	});

	it('opens on the first option when nothing is plotted', () => {
		expect(choice(stats('doubles', 'singles'), []).format).toBe('singles');
	});

	it("keeps the player's pick while it is an option, and falls back when it is not", () => {
		const sent = stats('singles', 'doubles');
		const picked = new FormatChoice(
			() => sent,
			() => [change('doubles', 5)]
		);
		picked.chosen = 'singles';
		expect(picked.format).toBe('singles');
		picked.chosen = 'doubles_men';
		expect(picked.format).toBe('doubles');
	});

	it('has no format when there is nothing to show', () => {
		const picked = choice(null, []);
		expect(picked.options).toEqual([]);
		expect(picked.format).toBeNull();
	});

	it('puts the switcher in Stats when Stats shows a format, else in the chart', () => {
		const changes = [change('singles', 4), change('doubles', 3)];
		expect(choice(stats('doubles'), changes).switcherIn).toBe('stats');
		// Loading, failed or hidden (a 404): Stats shows no format.
		expect(choice(null, changes).switcherIn).toBe('chart');
		// No counted match yet.
		expect(choice([], changes).switcherIn).toBe('chart');
		// Only breakdown stats, with the breakdown left out.
		expect(choice(stats('mixed_doubles'), changes, { breakdown: false }).switcherIn).toBe('chart');
	});
});
