import { ALPHABET, buildCode, type PlayerCode } from '#lib/domain/index.js';
import { PlaceSearch, type Place } from '#lib/features/places/index.js';
import type { PlaceResult, PlayerHit } from '../search.js';

const place = (city: string, region: string, country: string): Place => ({
	city,
	region,
	country,
	label: [city, region, country].filter(Boolean).join(', ')
});
export const AUSTIN = place('Austin', 'Texas', 'United States');
export const BERLIN = place('Berlin', '', 'Germany');

/** City suggestions that never leave the test: both cities, whatever is typed. */
export const cities = () => new PlaceSearch({ search: async () => [AUSTIN, BERLIN], delay: 0 });

/** `count` made-up players, with a Doubles rating that is a demonstration one. */
export function pageOf(count: number, hasMore = false, from = 0): PlaceResult {
	const items = Array.from({ length: count }, (_, n): PlayerHit => {
		return {
			code: buildCode('player', `MADEP2${ALPHABET[(from + n) % ALPHABET.length]}`) as PlayerCode,
			name: `Made-up Player ${from + n + 1}`,
			city: 'Austin',
			region: 'Texas',
			ratings: [
				{ format: 'doubles', value: 3.5, reliabilityLevel: 'building', demonstration: true }
			]
		};
	});
	return { ok: true, items, sent: count, hasMore };
}
