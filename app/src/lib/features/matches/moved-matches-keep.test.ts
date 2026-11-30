import { describe, expect, it } from 'vitest';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { MovedMatches } from './moved-matches.svelte.js';
import { sampleMatch } from './testing.js';

const A = buildCode('match', '7QK2H9WD3NF') as MatchCode;
const B = buildCode('match', '3FTB8ZRMK6P') as MatchCode;
const C = buildCode('match', 'X4NC2GHJ9VQ') as MatchCode;

/** A reader that counts how often each match is read. */
function counted() {
	const asked: string[] = [];
	const reads = new MovedMatches(async (code) => {
		asked.push(code);
		return sampleMatch({ code: code as Match['code'] });
	});
	return { reads, asked };
}

describe('MovedMatches keeps what it has read', () => {
	it('reads nothing again, and keeps each row read, when the same page loads again', async () => {
		const { reads, asked } = counted();
		await reads.load([A, B]);
		const again = reads.load([A, B]);
		// Right away, before anything answers: the rows stay as they were.
		expect(reads.get(A).status).toBe('ready');
		expect(reads.get(B).status).toBe('ready');
		await again;
		expect(asked).toEqual([A, B]);
	});

	it('reads nothing again on Older then Newer', async () => {
		const { reads, asked } = counted();
		await reads.load([A, B]);
		await reads.load([C]);
		const back = reads.load([A, B]);
		expect(reads.get(A).status).toBe('ready');
		await back;
		expect(asked).toEqual([A, B, C]);
	});

	it('reads a match that failed again', async () => {
		let calls = 0;
		const reads = new MovedMatches(async (code) => {
			calls++;
			if (calls === 1) throw new Error('down');
			return sampleMatch({ code: code as Match['code'] });
		});
		await reads.load([A]);
		expect(reads.get(A).status).toBe('failed');
		await reads.load([A]);
		expect(reads.get(A).status).toBe('ready');
		expect(calls).toBe(2);
	});
});
