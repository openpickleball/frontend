import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { ChanceCheck } from './match-chance.svelte.js';
import type { ChanceAnswerable, ChanceQuestion, MatchChance } from './services.js';

// One question at a time, and an answer only ever about the players it was asked for. Made-up codes.

const ME = 'P-AAAA-AAA1';
const SINGLES: ChanceQuestion = { format: 'singles', team: [ME], opponents: ['P-AAAA-AAA2'] };
const OTHER: ChanceQuestion = { ...SINGLES, opponents: ['P-AAAA-AAA3'] };

const CHANCE: MatchChance = {
	format: 'singles',
	gameTarget: 11,
	winBy: 2,
	bestOf: 1,
	winPercent: 57,
	players: [],
	unrated: [],
	demonstration: true
};

const refusal = (status: number) =>
	new AppError({
		kind: status === 404 ? 'not_found' : 'server',
		status,
		code: 'x',
		message: 'x',
		fields: {}
	});

type Held<T> = { resolve: (value: T) => void; reject: (cause: unknown) => void };

/** A check whose calls the test answers, and what each availability question was asked with. */
function held() {
	const asked: Held<MatchChance>[] = [];
	const available: (Held<ChanceAnswerable> & { fresh: boolean })[] = [];
	const check = new ChanceCheck(ME, {
		fetch: () => new Promise((resolve, reject) => asked.push({ resolve, reject })),
		available: (_own, { fresh = false } = {}) =>
			new Promise((resolve, reject) => available.push({ resolve, reject, fresh }))
	});
	return { check, asked, available };
}

describe('ChanceCheck', () => {
	it('opens once it knows estimates are on, and when it can not tell', async () => {
		for (const answer of ['on', 'unknown'] as const) {
			const { check, available } = held();
			expect(check.status).toBe('opening');
			const opening = check.open();
			available[0].resolve(answer);
			await opening;
			expect(available[0].fresh).toBe(false);
			expect(check.status).toBe('idle');
		}
	});

	it('is off when estimates are off', async () => {
		const { check, available } = held();
		const opening = check.open();
		available[0].resolve('off');
		await opening;
		expect(check.status).toBe('off');
	});

	it('goes from checking to the answer', async () => {
		const { check, asked } = held();
		const asking = check.ask(SINGLES);
		expect(check.status).toBe('checking');
		asked[0].resolve(CHANCE);
		expect(await asking).toBe(true);
		expect(check.status).toBe('ready');
		expect(check.chance).toEqual(CHANCE);
	});

	it('keeps the error of a failure, with no second question', async () => {
		const { check, asked, available } = held();
		const asking = check.ask(SINGLES);
		asked[0].reject(refusal(503));
		expect(await asking).toBe(true);
		expect(check.status).toBe('failed');
		expect(check.error?.status).toBe(503);
		expect(available).toHaveLength(0);
	});

	it.each([
		['off', 'off'],
		['on', 'failed'],
		['unknown', 'failed']
	] as const)('after a 404, asks again and with %s is %s', async (answer, status) => {
		const { check, asked, available } = held();
		const asking = check.ask(SINGLES);
		asked[0].reject(refusal(404));
		await expect.poll(() => available.length).toBe(1);
		expect(available[0].fresh).toBe(true);
		available[0].resolve(answer);
		expect(await asking).toBe(true);
		expect(check.status).toBe(status);
	});

	it('keeps the answer while the question is the same, and drops it once it is another', async () => {
		const { check, asked } = held();
		const asking = check.ask(SINGLES);
		asked[0].resolve(CHANCE);
		await asking;
		check.follow({ ...SINGLES });
		expect(check.status).toBe('ready');
		check.follow(OTHER);
		expect(check.status).toBe('idle');
		expect(check.chance).toBeNull();
	});

	it('drops an answer that comes after the players changed', async () => {
		const { check, asked } = held();
		const asking = check.ask(SINGLES);
		check.follow(OTHER);
		expect(check.status).toBe('idle');
		asked[0].resolve(CHANCE);
		expect(await asking).toBe(false);
		expect(check.status).toBe('idle');
		expect(check.chance).toBeNull();
	});

	it('drops the second question of a 404 that comes after the players changed', async () => {
		const { check, asked, available } = held();
		const asking = check.ask(SINGLES);
		asked[0].reject(refusal(404));
		await expect.poll(() => available.length).toBe(1);
		check.follow(OTHER);
		available[0].resolve('on');
		expect(await asking).toBe(false);
		expect(check.status).toBe('idle');
	});

	it('drops an older answer when a newer question is out', async () => {
		const { check, asked } = held();
		const first = check.ask(SINGLES);
		const second = check.ask(OTHER);
		asked[1].resolve({ ...CHANCE, winPercent: 43 });
		await second;
		asked[0].resolve(CHANCE);
		expect(await first).toBe(false);
		expect(check.chance?.winPercent).toBe(43);
	});

	it('stays off whatever the players do', async () => {
		const { check, available } = held();
		const opening = check.open();
		available[0].resolve('off');
		await opening;
		check.follow(OTHER);
		expect(check.status).toBe('off');
	});

	it('drops everything still to come once it is stopped', async () => {
		const { check, asked } = held();
		const asking = check.ask(SINGLES);
		check.stop();
		asked[0].resolve(CHANCE);
		expect(await asking).toBe(false);
		expect(check.chance).toBeNull();
	});
});
