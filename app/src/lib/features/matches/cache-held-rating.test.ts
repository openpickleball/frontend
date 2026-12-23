import { expect, it } from 'vitest';
import { MatchCache } from './cache.svelte.js';
import { TAMSIN, viewerMatch } from './testing.js';

// The holds list's matches have no `rating_change` field, but a match on hold has changed no rating,
// so a copy from that list must not turn a known null into "not known" (frontend#921).
it('keeps the null rating change of a held match that comes from the holds list', () => {
	const cache = new MatchCache(() => TAMSIN);
	const listed = viewerMatch({ a: true, b: true }, { status: 'confirmed', viewerState: 'on-hold' });
	cache.remember({ ...listed, ratingChange: null });
	cache.rememberHolds([{ match: listed, vouched: false }]);
	expect(cache.get(listed.code)).toEqual({ ...listed, ratingChange: null });
	expect(cache.get(listed.code)?.ratingChange).toBeNull();
});
