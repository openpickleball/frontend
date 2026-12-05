import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { STATS, formatStats, statsFailure } from './stats-testing.js';
import { PlayerStatsView, type StatsFetcher } from './stats.svelte.js';
import type { PlayerRatings, PlayerStats, Rating } from './types.js';

// Another player's stats on their profile: Singles and Doubles only, as the backend sent them.
// Made-up players and numbers.

const CODE = 'P-9HJD-3XKB';
const OTHER = 'P-4RWN-8TQX';

function rating(format: Rating['format'], value: number): Rating {
	return {
		format,
		value,
		reliability: 64,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		updatedAt: '2026-11-17T09:00:00Z',
		matchesPlayed: 12,
		lastPlayed: '2026-11-17'
	};
}

const RATINGS: PlayerRatings = {
	demonstration: true,
	ratings: [rating('doubles', 3.21), rating('mixed_doubles', 3.42)]
};

// Stats with a breakdown format the profile must leave out.
const WITH_MIXED: PlayerStats = {
	demonstration: true,
	formats: [...STATS.formats, formatStats({ format: 'mixed_doubles', matchesPlayed: 9 })]
};

const never = <T>() => new Promise<T>(() => {});

function deps(more: Partial<PlayerProfileDeps> = {}): PlayerProfileDeps {
	return {
		fetchProfile: async (code) => ({
			code,
			displayName: code === OTHER ? 'Tamsin V.' : 'Oren Quill',
			city: null,
			region: null,
			genderDivision: null,
			ageGroup: null
		}),
		fetchRatings: async () => RATINGS,
		...more
	};
}

async function profileWith(fetch: StatsFetcher, more: Partial<PlayerProfileDeps> = {}) {
	const stats = new PlayerStatsView(fetch);
	const screen = await render(PlayerProfile, { code: CODE, deps: deps(more), stats });
	return { screen, stats };
}

const statsSection = () => page.getByRole('region', { name: 'Stats' });
const blocks = () => page.getByTestId('format-stats').getByRole('listitem');

describe('PlayerProfile stats', () => {
	it('shows Stats between Current ratings and what the route puts below', async () => {
		const children = createRawSnippet(() => ({
			render: () => '<p data-testid="below">Rating history</p>'
		}));
		const stats = new PlayerStatsView(async () => STATS);
		const screen = await render(PlayerProfile, { code: CODE, deps: deps(), stats, children });
		await expect.element(statsSection()).toBeVisible();
		const headings = screen
			.getByRole('heading', { level: 2 })
			.elements()
			.map((heading) => heading.textContent?.trim());
		expect(headings).toEqual(['Current ratings', 'Stats']);
		const section = statsSection().element();
		const below = screen.getByTestId('below').element();
		const tiles = screen.getByTestId('ratings').element();
		expect(tiles.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(section.compareDocumentPosition(below) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('shows Singles and Doubles as sent, with the Demonstration label', async () => {
		await profileWith(async () => STATS);
		await expect.element(statsSection()).toBeVisible();
		expect(
			blocks()
				.elements()
				.map((block) => block.getAttribute('data-format'))
		).toEqual(['singles', 'doubles']);
		for (const block of blocks().elements()) expect(block.textContent).toContain('Demonstration');
		expect(statsSection().element().textContent).toContain('Average partner rating');
		expect(statsSection().element().textContent).not.toMatch(/OPEN rating|official/i);
	});

	it('leaves the breakdown out of the stats and the tiles, even when the backend sent it', async () => {
		const { screen } = await profileWith(async () => WITH_MIXED);
		await expect.element(statsSection()).toBeVisible();
		expect(screen.container.textContent).not.toMatch(/Mixed doubles|Doubles breakdown/);
		expect(screen.getByTestId('ratings').element().textContent).toContain('3.21');
		expect(screen.getByTestId('ratings').element().textContent).not.toContain('3.42');
	});

	it('shows reliability only on the rating tiles', async () => {
		await profileWith(async () => STATS);
		await expect.element(statsSection()).toBeVisible();
		expect(statsSection().element().textContent).not.toMatch(/Reliability/);
		await expect
			.element(statsSection().getByRole('img', { name: /^Reliability/ }))
			.not.toBeInTheDocument();
		await expect
			.element(
				page
					.getByTestId('ratings')
					.getByRole('img', { name: 'Reliability 64 out of 100, reliable' })
			)
			.toBeVisible();
	});

	it('says the player has no Singles or Doubles rating when the tiles are only breakdown', async () => {
		await profileWith(async () => STATS, {
			fetchRatings: async () => ({
				demonstration: true,
				ratings: [rating('mixed_doubles', 3.42)]
			})
		});
		await expect
			.element(page.getByText("Oren Quill doesn't have a Singles or Doubles rating yet."))
			.toBeVisible();
	});

	it('leaves the section out on a 404, with no word about why', async () => {
		const { screen } = await profileWith(async () => null);
		await expect.element(screen.getByTestId('ratings')).toBeVisible();
		await expect.element(statsSection()).not.toBeInTheDocument();
		expect(screen.container.textContent).not.toMatch(/stats|private|hidden/i);
	});

	it('says when no match has counted yet', async () => {
		await profileWith(async () => ({ demonstration: true, formats: [] }));
		await expect.element(statsSection().getByText('No counted matches yet.')).toBeVisible();
	});

	it('says when only breakdown matches have counted', async () => {
		await profileWith(async () => ({
			demonstration: true,
			formats: [formatStats({ format: 'mixed_doubles' })]
		}));
		await expect
			.element(statsSection().getByText('No counted Singles or Doubles matches yet.'))
			.toBeVisible();
	});

	it('waits for the stats before it shows the player', async () => {
		let answer!: (stats: PlayerStats | null) => void;
		const { screen } = await profileWith(() => new Promise((resolve) => (answer = resolve)));
		await expect.element(screen.getByText('Loading this player…')).toBeVisible();
		await expect.element(screen.getByTestId('ratings')).not.toBeInTheDocument();
		answer(null);
		await expect.element(screen.getByTestId('ratings')).toBeVisible();
		await expect.element(statsSection()).not.toBeInTheDocument();
	});

	it('drops a late answer for an earlier player', async () => {
		const answers: Record<string, (stats: PlayerStats) => void> = {};
		const stats = new PlayerStatsView(
			(code) => new Promise((resolve) => (answers[code] = resolve))
		);
		const screen = await render(PlayerProfile, { code: CODE, deps: deps(), stats });
		await expect.poll(() => answers[CODE]).toBeTypeOf('function');
		await screen.rerender({ code: OTHER, deps: deps(), stats });
		await expect.poll(() => answers[OTHER]).toBeTypeOf('function');
		answers[OTHER]({ demonstration: true, formats: [] });
		await expect.element(statsSection().getByText('No counted matches yet.')).toBeVisible();
		answers[CODE](STATS);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(blocks().elements()).toHaveLength(0);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Tamsin V.' }))
			.toBeVisible();
	});

	it("loads the stats again on the page's Try again", async () => {
		const fetchProfile = vi
			.fn<PlayerProfileDeps['fetchProfile']>()
			.mockRejectedValueOnce(
				new AppError({
					kind: 'server',
					status: 500,
					code: 'server_error',
					message: 'Server error.',
					fields: {}
				})
			)
			.mockImplementation(deps().fetchProfile);
		const fetch = vi.fn<StatsFetcher>(async () => STATS);
		await profileWith(fetch, { fetchProfile });
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(statsSection()).toBeVisible();
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it('shows a failure with Try again, which loads the stats again', async () => {
		const fetch = vi
			.fn<StatsFetcher>()
			.mockRejectedValueOnce(statsFailure('server'))
			.mockImplementationOnce(() => never())
			.mockResolvedValue(STATS);
		await profileWith(fetch);
		await expect.element(statsSection().getByText("These stats didn't load.")).toBeVisible();
		const retry = statsSection().getByRole('button', { name: 'Try again' });
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(statsSection().getByRole('status')).toHaveTextContent('Loading stats…');
		expect(fetch).toHaveBeenCalledTimes(2);
	});

	it("puts focus on the Stats section once the stats' Try again settles", async () => {
		const fetch = vi
			.fn<StatsFetcher>()
			.mockRejectedValueOnce(statsFailure('server'))
			.mockResolvedValue(STATS);
		await profileWith(fetch);
		const retry = statsSection().getByRole('button', { name: 'Try again' });
		await expect.element(retry).toBeVisible();
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(blocks().first()).toBeVisible();
		await expect.poll(() => document.activeElement).toBe(statsSection().element());
	});

	it("puts focus on the player's name when the stats' Try again finds them hidden", async () => {
		const fetch = vi
			.fn<StatsFetcher>()
			.mockRejectedValueOnce(statsFailure('server'))
			.mockResolvedValue(null);
		const { screen } = await profileWith(fetch);
		const retry = statsSection().getByRole('button', { name: 'Try again' });
		await expect.element(retry).toBeVisible();
		(retry.element() as HTMLElement).focus();
		await userEvent.keyboard('{Enter}');
		await expect.element(statsSection()).not.toBeInTheDocument();
		const name = screen.getByRole('heading', { level: 1, name: 'Oren Quill' });
		await expect.poll(() => document.activeElement).toBe(name.element());
	});
});
