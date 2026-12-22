import { beforeEach, describe, expect, it } from 'vitest';
import { forgetRankings, keepRanking, newRankingKey, recallRanking } from './kept-rankings.js';
import { EVERYWHERE } from './rankings.js';
import { rankingEntry } from './testing.js';

const ranking = {
	format: 'doubles' as const,
	area: EVERYWHERE,
	entries: [rankingEntry(1)],
	areaTooSmall: false,
	demonstration: true,
	hasMore: false
};

beforeEach(forgetRankings);

describe('kept rankings', () => {
	it('gives a ranking back under its key, for the same stamp only', () => {
		const key = newRankingKey();
		keepRanking(key, '0 quill@example.com', ranking);
		expect(recallRanking(key, '0 quill@example.com')).toBe(ranking);
		expect(recallRanking(key, '0 wren@example.com')).toBeNull();
		expect(recallRanking(key, '1 quill@example.com')).toBeNull();
		expect(recallRanking(key, null)).toBeNull();
		expect(recallRanking(newRankingKey(), '0 quill@example.com')).toBeNull();
	});

	it('forgets every ranking', () => {
		const key = newRankingKey();
		keepRanking(key, '0 quill@example.com', ranking);
		forgetRankings();
		expect(recallRanking(key, '0 quill@example.com')).toBeNull();
	});
});
