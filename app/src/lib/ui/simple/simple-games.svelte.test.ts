import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the sizes need the app styles
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import Fixture from './simple-games-fixture.test.svelte';

const game = (n: number) => page.getByRole('group', { name: `Game ${n}`, exact: true });
const button = (name: string) => page.getByRole('button', { name, exact: true });
const values = () => page.getByTestId('values');

describe('SimpleGames', () => {
	it('shows each game with its two labeled scores, at ids by game', async () => {
		await render(Fixture, {
			start: [
				{ a: '11', b: '7' },
				{ a: '', b: '' }
			]
		});
		const yours = game(1).getByRole('textbox', { name: 'Your team' });
		await expect.element(yours).toHaveValue('11');
		await expect.element(yours).toHaveAttribute('id', 'game-0-a');
		await expect
			.element(game(2).getByRole('textbox', { name: 'Other team' }))
			.toHaveAttribute('id', 'game-1-b');
		await expect.element(button('+ 1 point, your team, game 2')).toBeVisible();
	});

	it('writes typing and the point buttons back to the games', async () => {
		await render(Fixture);
		await userEvent.fill(game(1).getByRole('textbox', { name: 'Other team' }), '9');
		await button('+ 1 point, your team, game 1').click();
		await expect.element(values()).toHaveTextContent('1-9');
	});

	it('adds games up to the limit and removes any while more than one is left', async () => {
		await render(Fixture, { max: 2 });
		await expect.element(button('Remove game 1')).not.toBeInTheDocument();
		await button('Add a game').click();
		await expect.element(game(2)).toBeVisible();
		await expect.element(button('Add a game')).not.toBeInTheDocument();
		await userEvent.fill(game(1).getByRole('textbox', { name: 'Your team' }), '4');
		await button('Remove game 2').click();
		await expect.element(values()).toHaveTextContent('4-');
		await expect.element(button('Remove game 1')).not.toBeInTheDocument();
	});

	it('puts an error at its game and wires it to both scores', async () => {
		await render(Fixture, {
			start: [
				{ a: '11', b: '' },
				{ a: '', b: '' }
			],
			errors: { 0: 'Game 1: enter both scores.' }
		});
		await expect.element(game(1).getByText('Game 1: enter both scores.')).toBeVisible();
		for (const name of ['Your team', 'Other team']) {
			const field = game(1).getByRole('textbox', { name });
			await expect.element(field).toHaveAttribute('aria-invalid', 'true');
			await expect.element(field).toHaveAccessibleDescription('Game 1: enter both scores.');
		}
		await expect
			.element(game(2).getByRole('textbox', { name: 'Your team' }))
			.not.toHaveAttribute('aria-invalid');
	});
});
