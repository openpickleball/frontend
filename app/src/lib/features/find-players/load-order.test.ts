// find-players imports players, players imports record-match, and record-match extends this
// feature's `PlayerSearch` as it loads. Loading this feature first must still work.
import { describe, expect, it } from 'vitest';
import { PlayerSearch, lookupPlayer } from './index.js';
import { RecordMatchForm } from '#lib/features/record-match/index.js';

describe('find-players load order', () => {
	it('loads before record-match and players without a cycle error', () => {
		expect(PlayerSearch).toBeTypeOf('function');
		expect(lookupPlayer).toBeTypeOf('function');
		expect(RecordMatchForm).toBeDefined();
	});
});
