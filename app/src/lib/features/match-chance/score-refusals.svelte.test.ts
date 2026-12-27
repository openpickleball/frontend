import { afterEach, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup } from 'vitest-browser-svelte';
import type { ScoreChange, ScoreQuestion } from './score-change.js';
import {
	changeFor,
	failure,
	fillScore,
	mine,
	openScore,
	scoreButton,
	scoreFigure,
	theirs
} from './score-testing.js';

// A 422 belongs to the question it answered, so any change to that lets the next press ask
// (frontend#806). Made-up players, changes and refusals.

afterEach(() => cleanup());

const REFUSAL = 'A made-up refusal.';
const alerts = () => page.getByRole('alert');

/** Refuses the first question by this field, then answers. */
function refuseOnce(field: string) {
	let refused = false;
	return async (question: ScoreQuestion): Promise<ScoreChange> => {
		if (refused) return changeFor(question);
		refused = true;
		throw failure(422, { [field]: [REFUSAL] });
	};
}

const THREE: [string, string][] = [
	['11', '7'],
	['9', '11'],
	['11', '5']
];

/** The refusal is under this game, once, and focus is there. */
async function expectUnder(game: number) {
	await expect.element(mine(game)).toHaveFocus();
	await expect.element(mine(game)).toHaveAccessibleDescription(REFUSAL);
	expect(alerts().elements()).toHaveLength(1);
}

it('asks again after a refused match gets more games', async () => {
	const { fetch } = await openScore({ fetch: refuseOnce('query.best_of') });
	await fillScore(['11', '7']);
	await scoreButton().click();
	await expectUnder(1);
	await page.getByRole('button', { name: 'Add a game' }).click();
	await mine(2).fill('9');
	await theirs(2).fill('11');
	await page.getByRole('button', { name: 'Add a game' }).click();
	await mine(3).fill('11');
	await theirs(3).fill('5');
	expect(alerts().elements()).toHaveLength(0);
	await scoreButton().click();
	await expect.element(scoreFigure()).toBeVisible();
	expect(fetch).toHaveBeenCalledTimes(2);
});

it('asks again after a refused match gets another Win by', async () => {
	const { fetch } = await openScore({ fetch: refuseOnce('query.games') });
	await fillScore(...THREE);
	await scoreButton().click();
	await expectUnder(3);
	await page.getByRole('radio', { name: '1', exact: true }).click();
	expect(alerts().elements()).toHaveLength(0);
	await scoreButton().click();
	await expect.element(scoreFigure()).toBeVisible();
	expect(fetch).toHaveBeenCalledTimes(2);
});

it('asks again after another game than the refused one is corrected', async () => {
	const { fetch } = await openScore({ fetch: refuseOnce('query.games.2') });
	await fillScore(...THREE);
	await scoreButton().click();
	await expectUnder(3);
	await theirs(1).fill('8');
	expect(alerts().elements()).toHaveLength(0);
	await scoreButton().click();
	await expect.element(scoreFigure()).toBeVisible();
	expect(fetch).toHaveBeenCalledTimes(2);
});

it('says that it failed when the refused game is not on the page', async () => {
	await openScore({ fetch: refuseOnce('query.games.7') });
	await fillScore(...THREE);
	await scoreButton().click();
	await expect.element(alerts()).toMatchTextContent("We can't estimate this match.");
	await expect.element(scoreButton()).toHaveFocus();
});
