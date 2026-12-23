import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { MatchFormat } from '#lib/domain/index.js';
import Fixture from './player-card-fixture.test.svelte';
import { DOUBLES, DOUBLES_STATS } from './player-card-testing.js';
import { STATS_CODE, statsFailure } from './stats-testing.js';
import type { InsightsSummary, PlayerStats } from './types.js';

// With no stats to show, the player card has no row for them, whatever the best runs answer
// (frontend#922). A row that says they didn't load would offer a try that can't help. Every name
// and number is made up.

afterEach(async () => {
	await cleanup();
});

const dialog = () => page.getByRole('dialog', { name: 'Share your player card' });
const row = () => dialog().getByTestId('card-stats');

async function open(stats: () => Promise<PlayerStats | null>) {
	const fetchInsights = vi.fn(async (format: MatchFormat): Promise<InsightsSummary> => {
		void format;
		throw statsFailure();
	});
	const screen = await render(Fixture, {
		code: STATS_CODE,
		ratings: [DOUBLES],
		name: 'Riley Marsh',
		city: '',
		region: '',
		picture: null,
		fetchStats: stats,
		fetchInsights,
		sameAccount: async () => true
	});
	await screen.getByRole('button', { name: 'Open' }).click();
	await expect.element(dialog()).toBeVisible();
	return fetchInsights;
}

it.each<[string, PlayerStats | null]>([
	['a 404', null],
	['no counted match', { demonstration: true, formats: [] }]
])('has no row for the stats after %s, though the best run failed', async (_, answer) => {
	let give!: (stats: PlayerStats | null) => void;
	const fetchInsights = await open(() => new Promise((resolve) => (give = resolve)));
	// Both reads start together: the best run has failed before the stats answer.
	await expect.poll(() => fetchInsights.mock.calls.length).toBe(1);
	give(answer);
	await expect.element(row()).not.toBeInTheDocument();
	await expect.element(dialog().getByRole('alert')).not.toBeInTheDocument();
});

it('says that the stats did not load when there are some and the best run failed', async () => {
	await open(async () => ({ demonstration: true, formats: [DOUBLES_STATS] }));
	await expect
		.element(dialog().getByRole('alert'))
		.toHaveTextContent("Your stats didn't load. You can share the card without them.");
});
