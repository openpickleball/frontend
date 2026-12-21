/** Simple view's record form (frontend#761): how it starts, its rules, the day and the players. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { todayLocal } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { addDays, dayLabel } from './simple-record.js';
import { fakePage } from './simple-record-history.svelte.js';
import {
	button,
	code,
	fullDraft,
	group,
	h1,
	nameOf,
	openRecord,
	playedWith,
	radio
} from './simple-record-testing.js';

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

const rules = () => page.getByTestId('record-rules');
const game = (n: number) => group(`Game ${n}`);

describe('Record a match in Simple view', () => {
	it('starts with standard doubles today, three empty games, and says the rules in words', async () => {
		await openRecord();
		await expect.element(h1('Record a match')).toBeVisible();
		await expect
			.element(rules())
			.toHaveTextContent('Doubles, games to 11, side-out scoring, win by 2.');
		await expect.element(radio('Today')).toBeChecked();
		await expect.element(game(3)).toBeVisible();
		await expect.element(game(4)).not.toBeInTheDocument();
		await expect.element(group('Your partner')).toBeVisible();
		await expect.element(group('Other team, second player')).toBeVisible();
		expect(button('Check the match').elements()).toHaveLength(1);
	});

	it('changes the rules on the Other rules page, and the words follow', async () => {
		await openRecord();
		await button('Other rules').click();
		await expect.element(h1('Other rules')).toBeVisible();
		expect(fakePage.state.simpleRecord).toEqual({ step: 'rules' });
		await radio('Singles').click();
		await radio('Games to 15').click();
		await radio('Rally scoring').click();
		await radio('Win by 1').click();
		await userEvent.fill(page.getByRole('textbox', { name: 'Score cap' }), '17');
		await button('Done').click();
		await expect
			.element(rules())
			.toHaveTextContent('Singles, games to 15, rally scoring, win by 1, score cap 17.');
		await expect.element(group('The other player')).toBeVisible();
		await expect.element(group('Your partner')).not.toBeInTheDocument();
		await expect.element(game(1).getByRole('textbox', { name: 'You', exact: true })).toBeVisible();
	});

	it('offers the days before yesterday, then a typed day', async () => {
		const { drafts } = await openRecord();
		await radio('Another day').click();
		const third = dayLabel(addDays(todayLocal(), -3));
		await expect.element(group('Which day?')).toBeVisible();
		await radio(third).click();
		await radio('Earlier than that').click();
		const field = page.getByRole('textbox', { name: 'Type the day' });
		await expect.element(field).toHaveAccessibleDescription('For example December 3, or 12/3.');
		await radio('Yesterday').click();
		await expect.element(group('Which day?')).not.toBeInTheDocument();
		// Yesterday is kept, so a reload finds it.
		await vi.waitFor(() =>
			expect(drafts.store.read(code('tamsin'))?.playedOn).toBe(addDays(todayLocal(), -1))
		);
	});

	it('offers recent players in each slot, leaving out who is in another slot', async () => {
		await openRecord({ recent: async () => [playedWith('oren', 'bea', 'kit')] });
		const partner = group('Your partner');
		await partner.getByRole('button', { name: nameOf('oren'), exact: true }).click();
		await expect.element(partner.getByText(nameOf('oren'), { exact: true })).toBeVisible();
		await expect.element(partner.getByRole('button', { name: 'Change this player' })).toHaveFocus();
		const first = group('Other team, first player');
		await expect
			.element(first.getByRole('button', { name: nameOf('oren'), exact: true }))
			.not.toBeInTheDocument();
		await expect
			.element(first.getByRole('button', { name: nameOf('kit'), exact: true }))
			.toBeVisible();
		await expect.element(first.getByRole('button', { name: 'Someone else' })).toBeVisible();
		await partner.getByRole('button', { name: 'Change this player' }).click();
		await expect
			.element(partner.getByRole('button', { name: nameOf('oren'), exact: true }))
			.toHaveFocus();
	});

	it('shows only Someone else while recent players load, and after the read fails', async () => {
		await openRecord({ recent: () => new Promise(() => {}) });
		const partner = group('Your partner');
		await expect.element(partner.getByRole('button', { name: 'Someone else' })).toBeVisible();
		expect(partner.getByRole('button').elements()).toHaveLength(1);
	});

	it('shows only Someone else after the read of recent players fails, with no error', async () => {
		await openRecord({ recent: async () => Promise.reject(new Error('offline')) });
		const partner = group('Your partner');
		await expect.element(partner.getByRole('button', { name: 'Someone else' })).toBeVisible();
		expect(partner.getByRole('button').elements()).toHaveLength(1);
		expect(page.getByRole('alert').elements()).toHaveLength(0);
	});

	it('puts back a kept draft, with its own games and day', async () => {
		await openRecord({ draft: fullDraft({ playedOn: addDays(todayLocal(), -2) }) });
		await expect.element(radio('Another day')).toBeChecked();
		await expect.element(radio(dayLabel(addDays(todayLocal(), -2)))).toBeChecked();
		await expect.element(group('Your partner').getByText(nameOf('oren'))).toBeVisible();
		await expect.element(game(2)).toBeVisible();
		await expect.element(game(3)).not.toBeInTheDocument();
	});

	it('keeps nothing while nothing is entered, and keeps a started match', async () => {
		const { drafts } = await openRecord();
		await userEvent.fill(game(1).getByRole('textbox', { name: 'Your team' }), '11');
		await vi.waitFor(() =>
			expect(drafts.store.read(code('tamsin'))?.games[0]).toEqual({ a: '11', b: '' })
		);
		await userEvent.clear(game(1).getByRole('textbox', { name: 'Your team' }));
		await vi.waitFor(() => expect(drafts.items.size).toBe(0));
	});
});
