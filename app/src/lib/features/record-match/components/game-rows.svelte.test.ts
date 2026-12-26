import { afterEach, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { RecordForm } from '../form.svelte.js';
import GameRows from './game-rows.svelte';

// The score rows on their own, as another form uses them. The record form's tests cover them inside
// it. Made-up player.

const ME = buildCode('player', '4RWN8TQ') as PlayerCode;
const WORDS = {
	columnA: 'You',
	columnB: 'Opponents',
	pointsA: "your team's points",
	pointsB: "opponents' points"
};

async function open(errors: Record<string, string[]> = {}) {
	const form = new RecordForm(ME);
	const screen = await render(GameRows, { form, errors, words: WORDS });
	return { ...screen, form };
}

const score = (game: number, whose: string) => page.getByLabelText(`Game ${game}, ${whose}`);
const add = () => page.getByRole('button', { name: 'Add a game' });

afterEach(() => cleanup());

it('writes what is typed into the form, your team first', async () => {
	const { form } = await open();
	await score(1, WORDS.pointsA).fill('11');
	await score(1, WORDS.pointsB).fill('7');
	expect(form.input.games).toEqual([{ teamA: 11, teamB: 7 }]);
	expect(page.getByRole('button', { name: /^Remove/ }).elements()).toHaveLength(0);
});

it('adds up to five games, and goes to each new one', async () => {
	await open();
	for (const game of [2, 3, 4, 5]) {
		await add().click();
		await expect.element(score(game, WORDS.pointsA)).toHaveFocus();
	}
	expect(add().elements()).toHaveLength(0);
	await expect.element(page.getByText('Up to 5 games.')).toBeVisible();
});

it('keeps focus in the games after Remove', async () => {
	const { form } = await open();
	await add().click();
	await userEvent.keyboard('11');
	await page.getByRole('button', { name: 'Remove game 1' }).click();
	await expect.element(score(1, WORDS.pointsA)).toHaveFocus();
	expect(form.games).toEqual([{ a: '11', b: '' }]);
});

it('shows only the errors it is given, on their game', async () => {
	const { form } = await open({ 'games.0': ['Game 1: enter both scores.'] });
	form.submitted = true;
	const box = score(1, WORDS.pointsA);
	await expect.element(box).toHaveAttribute('aria-invalid', 'true');
	await expect.element(box).toHaveAccessibleDescription('Game 1: enter both scores.');
	expect(page.getByRole('alert').elements()).toHaveLength(1);
});
