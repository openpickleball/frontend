import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import type { MatchFormat } from '#lib/domain/index.js';
import Fixture from './player-card-fixture.test.svelte';
import { DOUBLES, DOUBLES_STATS } from './player-card-testing.js';
import { STATS_CODE, statsFailure } from './stats-testing.js';
import type { InsightsSummary, PlayerStats } from './types.js';

// The best runs answer for whoever the cookie signs in, and another tab can change that
// (frontend#922). So the player card keeps no stats until the backend says that the account is
// still the same. Every name and number is made up.

afterEach(async () => {
	await cleanup();
});

const STATS: PlayerStats = { demonstration: true, formats: [DOUBLES_STATS] };

/** An answer a test gives when it wants to. */
function later<T>() {
	let give!: (value: T) => void;
	const answer = new Promise<T>((resolve) => (give = resolve));
	return { answer, give };
}

async function open(sameAccount: () => Promise<boolean>, more = {}) {
	const screen = await render(Fixture, {
		code: STATS_CODE,
		ratings: [DOUBLES],
		name: 'Riley Marsh',
		city: '',
		region: '',
		picture: null,
		fetchStats: async () => STATS,
		fetchInsights: async (format: MatchFormat) =>
			({ format, streaks: { bestWin: 6 } }) as InsightsSummary,
		sameAccount,
		...more
	});
	await screen.getByRole('button', { name: 'Open' }).click();
	await expect.element(dialog()).toBeVisible();
	return screen;
}

const dialog = () => page.getByRole('dialog', { name: 'Share your player card' });
const card = () => page.getByTestId('share-card');
const stats = () => dialog().getByRole('switch', { name: 'Show my stats' });
const row = () => dialog().getByTestId('card-stats');

it('has no stats and no row for them once another account is signed in', async () => {
	const sameAccount = vi.fn(async () => false);
	await open(sameAccount);
	await expect.element(row()).not.toBeInTheDocument();
	await expect.element(stats()).not.toBeInTheDocument();
	await expect.element(card()).not.toHaveAccessibleName(/matches|best run/);
	expect(sameAccount).toHaveBeenCalledTimes(1);
});

it('says that the stats did not load when the account is not known, and asks again', async () => {
	const sameAccount = vi
		.fn<() => Promise<boolean>>()
		.mockRejectedValueOnce(statsFailure())
		.mockResolvedValueOnce(true);
	await open(sameAccount);
	await expect
		.element(dialog().getByRole('alert'))
		.toHaveTextContent("Your stats didn't load. You can share the card without them.");
	await expect.element(stats()).not.toBeInTheDocument();
	await expect.element(card()).not.toHaveAccessibleName(/matches|best run/);
	await dialog().getByRole('button', { name: 'Try again' }).click();
	await expect.element(stats()).toBeChecked();
	expect(sameAccount).toHaveBeenCalledTimes(2);
});

it('asks after both reads have answered, and shows the stats of the same account', async () => {
	const best = later<InsightsSummary>();
	const account = later<boolean>();
	const sameAccount = vi.fn(() => account.answer);
	const fetchInsights = vi.fn(() => best.answer);
	await open(sameAccount, { fetchInsights });
	await expect.poll(() => fetchInsights.mock.calls.length).toBe(1);
	expect(sameAccount).not.toHaveBeenCalled();
	best.give({ format: 'doubles', streaks: { bestWin: 6 } } as InsightsSummary);
	await expect.poll(() => sameAccount.mock.calls.length).toBe(1);
	await expect.element(dialog().getByRole('status')).toHaveTextContent('Loading your stats…');
	await expect.element(card()).not.toHaveAccessibleName(/matches|best run/);
	account.give(true);
	await expect.element(stats()).toBeChecked();
	await expect.element(card()).toHaveAccessibleName(/48 matches.*best run 6 wins/);
});

it('drops an answer that lands after the dialog closed', async () => {
	const first = later<boolean>();
	const second = later<boolean>();
	const sameAccount = vi
		.fn<() => Promise<boolean>>()
		.mockReturnValueOnce(first.answer)
		.mockReturnValueOnce(second.answer);
	const screen = await open(sameAccount);
	await expect.poll(() => sameAccount.mock.calls.length).toBe(1);
	await userEvent.keyboard('{Escape}');
	await expect.element(dialog()).not.toBeInTheDocument();
	await screen.getByRole('button', { name: 'Open' }).click();
	await expect.poll(() => sameAccount.mock.calls.length).toBe(2);
	first.give(true);
	await first.answer;
	await expect.element(dialog().getByRole('status')).toHaveTextContent('Loading your stats…');
	await expect.element(stats()).not.toBeInTheDocument();
	second.give(true);
	await expect.element(stats()).toBeChecked();
});
