import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { MovedMatches } from './moved-matches.svelte.js';
import { sampleMatch } from './testing.js';

const A = buildCode('match', '7QK2H9WD3NF') as MatchCode;
const B = buildCode('match', '3FTB8ZRMK6P') as MatchCode;

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((yes, no) => {
		resolve = yes;
		reject = no;
	});
	return { promise, resolve, reject };
}

describe('MovedMatches', () => {
	it('reads each match once, and keeps each as it lands', async () => {
		const asked: string[] = [];
		const reads = new MovedMatches(async (code) => {
			asked.push(code);
			return sampleMatch({ code: code as Match['code'] });
		});
		expect(reads.get(A)).toEqual({ status: 'loading' });
		const done = reads.load([A, B, A]);
		expect(reads.get(A)).toEqual({ status: 'loading' });
		await done;
		expect(asked).toEqual([A, B]);
		expect(reads.get(A)).toMatchObject({ status: 'ready', match: { code: A } });
		expect(reads.get(B)).toMatchObject({ status: 'ready', match: { code: B } });
	});

	it('marks a match that fails or 404s as failed, and keeps the others', async () => {
		const reads = new MovedMatches(async (code) => {
			if (code === A) {
				throw new AppError({
					kind: 'not_found',
					status: 404,
					code: 'not_found',
					message: 'x',
					fields: {}
				});
			}
			return sampleMatch({ code: code as Match['code'] });
		});
		await reads.load([A, B]);
		expect(reads.get(A)).toEqual({ status: 'failed' });
		expect(reads.get(B).status).toBe('ready');
	});

	it('drops the answers for an earlier page', async () => {
		const first = deferred<Match>();
		const reads = new MovedMatches((code) =>
			code === A ? first.promise : Promise.resolve(sampleMatch({ code: code as Match['code'] }))
		);
		const old = reads.load([A]);
		await reads.load([B]);
		first.resolve(sampleMatch({ code: A }));
		await old;
		// A is not on this page, so it is not known, and B is.
		expect(reads.get(A)).toEqual({ status: 'loading' });
		expect(reads.get(B).status).toBe('ready');
	});

	it('drops a late failure for an earlier page', async () => {
		const first = deferred<Match>();
		const second = deferred<Match>();
		const answers = [first, second];
		const reads = new MovedMatches(() => (answers.shift() ?? first).promise);
		const old = reads.load([A]);
		const now = reads.load([A]);
		first.reject(new Error('late'));
		await old;
		expect(reads.get(A)).toEqual({ status: 'loading' });
		second.resolve(sampleMatch({ code: A }));
		await now;
		expect(reads.get(A).status).toBe('ready');
	});

	it('drops answers that land after cancel()', async () => {
		const answer = deferred<Match>();
		const reads = new MovedMatches(() => answer.promise);
		const done = reads.load([A]);
		reads.cancel();
		answer.resolve(sampleMatch({ code: A }));
		await done;
		expect(reads.get(A)).toEqual({ status: 'loading' });
	});
});
