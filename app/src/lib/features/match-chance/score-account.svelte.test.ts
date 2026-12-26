import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup } from 'vitest-browser-svelte';
import type { ScoreChange } from './score-change.js';
import {
	changeFor,
	failure,
	fillScore,
	openScore,
	scoreButton,
	scoreFigure,
	theirs
} from './score-testing.js';

// The backend answers for whoever the cookie signs in, and another tab can change that. So Try a
// score asks whether the account is still the same before it asks, and before it uses the answer
// (frontend#806). Made-up players and changes.

afterEach(() => cleanup());

const alerts = () => page.getByRole('alert');
/** Time for something that must not happen. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

/** Answers one after another, and the last one from then on. */
function inTurn(...answers: (boolean | Error)[]) {
	return async () => {
		const answer = answers.length > 1 ? answers.shift()! : answers[0];
		if (answer instanceof Error) throw answer;
		return answer;
	};
}

async function expectNothing() {
	await settle();
	expect(scoreFigure().elements()).toHaveLength(0);
	expect(alerts().elements()).toHaveLength(0);
	await expect.element(page.getByTestId('score-status')).toHaveTextContent('');
	// Still waiting: the page follows the account that is signed in now.
	await expect.element(scoreButton()).toHaveAttribute('aria-disabled', 'true');
}

it('asks before the question and before its answer, and nothing before a press', async () => {
	const order: string[] = [];
	await openScore({
		sameAccount: async () => (order.push('account'), true),
		fetch: (question) => (order.push('score'), changeFor(question))
	});
	await fillScore(['11', '7']);
	expect(order).toEqual([]);
	await scoreButton().click();
	await expect.element(scoreFigure()).toBeVisible();
	expect(order).toEqual(['account', 'score', 'account']);
});

describe('another account', () => {
	it('is asked nothing when it signed in before the press', async () => {
		const { fetch, sameAccount } = await openScore({ sameAccount: async () => false });
		await fillScore(['11', '7']);
		await scoreButton().click();
		await expect.poll(() => sameAccount.mock.calls.length).toBe(1);
		await expectNothing();
		expect(fetch).not.toHaveBeenCalled();
	});

	it('never has its change shown when it signed in meanwhile', async () => {
		const { fetch } = await openScore({ sameAccount: inTurn(true, false) });
		await fillScore(['11', '7']);
		await scoreButton().click();
		await expect.poll(() => fetch.mock.calls.length).toBe(1);
		await expectNothing();
	});

	it.each([
		['a 404', failure(404)],
		['a refused game', failure(422, { 'query.games.0': ['Game 1: made-up refusal.'] })],
		['a 503', failure(503)]
	])('never has %s of its own shown', async (_name, refused) => {
		const { fetch, available } = await openScore({
			sameAccount: inTurn(true, false),
			fetch: () => Promise.reject(refused)
		});
		await fillScore(['11', '7']);
		await scoreButton().click();
		await expect.poll(() => fetch.mock.calls.length).toBe(1);
		await expectNothing();
		// No second look at whether it is turned off: only the one as the form opened.
		expect(available).toHaveBeenCalledOnce();
	});
});

it('does not send a score that was edited while the account was checked', async () => {
	let answer: (same: boolean) => void = () => {};
	const { fetch } = await openScore({
		sameAccount: () => new Promise((resolve) => (answer = resolve))
	});
	await fillScore(['11', '7']);
	await scoreButton().click();
	await expect.element(scoreButton()).toHaveAttribute('aria-disabled', 'true');
	await theirs().fill('5');
	await expect.element(scoreButton()).toHaveAttribute('aria-disabled', 'false');
	answer(true);
	await settle();
	expect(fetch).not.toHaveBeenCalled();
	expect(scoreFigure().elements()).toHaveLength(0);
});

describe('an account that can not be checked', () => {
	it.each([
		['before the question', [] as boolean[]],
		['before its answer is used', [true]]
	])('says so in the shared words, %s, and a new press works', async (_name, first) => {
		for (const [status, advice] of [
			[503, 'on our side'],
			[404, 'on our side'],
			[null, 'Check your connection and try again.']
		] as const) {
			const { available } = await openScore({
				sameAccount: inTurn(...first, failure(status), true),
				fetch: async (question): Promise<ScoreChange> => changeFor(question)
			});
			await fillScore(['11', '7']);
			await scoreButton().click();
			await expect.element(alerts()).toMatchTextContent("We can't estimate this match.");
			await expect.element(alerts()).toMatchTextContent(advice);
			await expect.element(alerts()).not.toMatchTextContent(/Someone else|can't be found/);
			expect(scoreFigure().elements()).toHaveLength(0);
			expect(available).toHaveBeenCalledOnce();
			await scoreButton().click();
			await expect.element(scoreFigure()).toBeVisible();
			await cleanup();
		}
	});
});
