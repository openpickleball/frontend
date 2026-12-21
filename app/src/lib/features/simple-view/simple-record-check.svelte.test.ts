/** "Check the match" in Simple view (frontend#761): each error at its field, focus on the first. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { todayLocal } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { TOO_OLD_MESSAGE } from '#lib/features/record-match/index.js';
import { addDays, typedText } from './simple-record.js';
import { fakePage } from './simple-record-history.svelte.js';
import { ME, button, fullDraft, group, h1, openRecord, radio } from './simple-record-testing.js';

// The router and the page state are stand-ins: `simple-record-history` keeps a made-up history.
vi.mock('$app/navigation', async () => ({
	goto: (await import('./simple-record-history.svelte.js')).fakeGoto
}));
vi.mock('$app/state', async () => ({
	page: (await import('./simple-record-history.svelte.js')).fakePage
}));
vi.mock('./step-back.js', async () => ({
	stepBack: (await import('./simple-record-history.svelte.js')).back
}));

afterEach(() => session.reset());

const game = (n: number) => group(`Game ${n}`);
const check = () => button('Check the match').click();

describe('Check the match', () => {
	it('says what each empty slot needs, in its own words, with focus on the first', async () => {
		await openRecord();
		await userEvent.fill(game(1).getByRole('textbox', { name: 'Your team' }), '11');
		await userEvent.fill(game(1).getByRole('textbox', { name: 'Other team' }), '7');
		await check();
		const partner = group('Your partner');
		await expect.element(partner.getByText('Choose your partner.')).toBeVisible();
		await expect
			.element(
				group('Other team, second player').getByText('Choose the second player on the other team.')
			)
			.toBeVisible();
		await expect.element(partner.getByRole('button', { name: 'Someone else' })).toHaveFocus();
		await expect
			.element(partner.getByRole('button', { name: 'Someone else' }))
			.toHaveAccessibleDescription('Choose your partner.');
		expect(fakePage.state.simpleRecord).toBeUndefined();
	});

	it('drops empty games at the end and puts a one-sided game error at its game', async () => {
		await openRecord({
			draft: fullDraft({
				games: [
					{ a: '11', b: '' },
					{ a: '', b: '' }
				]
			})
		});
		await check();
		await expect.element(game(2)).not.toBeInTheDocument();
		await expect.element(game(1).getByText('Game 1: enter both scores.')).toBeVisible();
		await expect
			.element(game(1).getByRole('textbox', { name: 'Other team' }))
			.toHaveAttribute('aria-invalid', 'true');
		await expect.element(game(1).getByRole('textbox', { name: 'Your team' })).toHaveFocus();
	});

	it('asks for a day when Another day has none', async () => {
		await openRecord({ draft: fullDraft() });
		await radio('Another day').click();
		await check();
		await expect.element(group('Which day?').getByText('Choose the day you played.')).toBeVisible();
		await expect.element(page.getByRole('radio').nth(3)).toHaveFocus();
	});

	it('says when a typed day can not be read, and keeps the date as it was', async () => {
		const { drafts } = await openRecord({ draft: fullDraft() });
		await radio('Another day').click();
		await radio('Earlier than that').click();
		const field = page.getByRole('textbox', { name: 'Type the day' });
		await userEvent.fill(field, 'Smarch 3');
		await check();
		await expect
			.element(
				page.getByText(`We couldn't read "Smarch 3" as a date. Type it like December 3, or 12/3.`)
			)
			.toBeVisible();
		await expect.element(field).toHaveFocus();
		await expect.element(field).toHaveAttribute('aria-invalid', 'true');
		expect(drafts.store.read(ME)?.playedOn).toBe(todayLocal());
		expect(fakePage.state.simpleRecord).toBeUndefined();
	});

	it('refuses a typed day more than 30 days ago in the form own words', async () => {
		await openRecord({ draft: fullDraft() });
		await radio('Another day').click();
		await radio('Earlier than that').click();
		const field = page.getByRole('textbox', { name: 'Type the day' });
		await userEvent.fill(field, typedText(addDays(todayLocal(), -45), todayLocal()));
		await check();
		await expect.element(page.getByText(TOO_OLD_MESSAGE)).toBeVisible();
		await expect.element(field).toHaveFocus();
	});

	it('puts a rules error at the rules line and moves focus to Other rules', async () => {
		await openRecord({ draft: fullDraft({ scoreCap: 'x' }) });
		await check();
		const other = button('Other rules');
		await expect.element(other).toHaveFocus();
		const message = other.element().getAttribute('aria-describedby');
		expect(message).toBeTruthy();
		await other.click();
		await expect.element(h1('Other rules')).toBeVisible();
		await expect
			.element(page.getByRole('textbox', { name: 'Score cap' }))
			.toHaveAttribute('aria-invalid', 'true');
	});

	it('opens Send this match? when nothing is wrong', async () => {
		await openRecord({ draft: fullDraft() });
		await check();
		await expect.element(h1('Send this match?')).toBeVisible();
		expect(fakePage.state.simpleRecord).toEqual({ step: 'ask' });
	});
});
