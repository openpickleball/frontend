import { describe, expect, it } from 'vitest';
import { matchesAddress } from './list-address.js';

describe('matchesAddress', () => {
	it('is the list under the player, with the query after it', () => {
		expect(matchesAddress('P-4RWN-8TQ3')).toBe('/players/P-4RWN-8TQ3/matches');
		expect(matchesAddress('P-4RWN-8TQ3', '?show=needs-you')).toBe(
			'/players/P-4RWN-8TQ3/matches?show=needs-you'
		);
	});

	it('keeps what /matches was opened with, as the redirect does', () => {
		const search = '?format=doubles&show=disputed&show=on-hold&page=2';
		expect(matchesAddress('P-4RWN-8TQ3', search)).toBe(`/players/P-4RWN-8TQ3/matches${search}`);
	});

	it('is /matches while there is no player code', () => {
		expect(matchesAddress(null)).toBe('/matches');
		expect(matchesAddress(null, '?show=needs-you')).toBe('/matches?show=needs-you');
	});
});
