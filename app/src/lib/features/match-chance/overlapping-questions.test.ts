import { describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { createChanceAvailability } from './services.js';

// Two callers who ask whether estimates are on at the same time. Made-up codes.

const ME = 'P-AAAA-AAA1';

/** Questions that stay out until the test answers them, by the order they were sent in. */
function held() {
	const answers: ((status: number) => void)[] = [];
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: () =>
			new Promise<Response>((resolve) => {
				answers.push((status) =>
					resolve(
						new Response(JSON.stringify({ code: 'x', message: 'x', errors: [] }), {
							status,
							headers: { 'Content-Type': 'application/json' }
						})
					)
				);
			})
	});
	const available = createChanceAvailability({ api });
	/** Waits until this many questions are out, and no more. */
	async function sent(count: number) {
		await new Promise((resolve) => setTimeout(resolve));
		expect(answers).toHaveLength(count);
	}
	return { available, answers, sent };
}

describe('questions that overlap', () => {
	it('are one question, with one answer for both', async () => {
		const { available, answers, sent } = held();
		const both = Promise.all([available(ME), available(ME)]);
		await sent(1);
		answers[0](422);
		expect(await both).toEqual(['on', 'on']);
		expect(await available(ME)).toBe('on');
		await sent(1);
	});

	it('share an answer that is not known, and the next one asks again', async () => {
		const { available, answers, sent } = held();
		const both = Promise.all([available(ME), available(ME)]);
		await sent(1);
		answers[0](503);
		expect(await both).toEqual(['unknown', 'unknown']);
		const next = available(ME);
		await sent(2);
		answers[1](422);
		expect(await next).toBe('on');
	});

	it('are two when one is fresh, and each gets its own answer', async () => {
		const { available, answers, sent } = held();
		const first = available(ME);
		await sent(1);
		const fresh = available(ME, { fresh: true });
		await sent(2);
		answers[0](422);
		expect(await first).toBe('on');
		answers[1](404);
		expect(await fresh).toBe('off');
		expect(await available(ME)).toBe('off');
	});

	it('keep the newer answer when the older one comes last', async () => {
		const { available, answers, sent } = held();
		const older = available(ME);
		await sent(1);
		const fresh = available(ME, { fresh: true });
		await sent(2);
		answers[1](404);
		expect(await fresh).toBe('off');
		answers[0](422);
		await older;
		expect(await available(ME)).toBe('off');
		await sent(2);
	});

	it('are not shared by two players', async () => {
		const { available, answers, sent } = held();
		const mine = available(ME);
		const other = available('P-AAAA-AAA2');
		await sent(2);
		answers[0](401);
		answers[1](422);
		expect(await mine).toBe('unknown');
		expect(await other).toBe('on');
	});
});
