import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PlayerDetail from './player-detail.svelte';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { HEAD_TO_HEAD, PARTNERS, PROFILE_CODE, VIEWER_CODE } from './partner-stats-testing.js';
import {
	HeadToHeadView,
	PartnerStatsView,
	type HeadToHeadFetcher,
	type PartnerStatsFetcher
} from './partner-stats.svelte.js';
import { STATS } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { HeadToHead, PartnerStats } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// The Your record section on the compare page. Partners are not a section there: they only feed
// its "You with them as partner" group. Made-up players and records.

function deps(more: Partial<PlayerProfileDeps> = {}): PlayerProfileDeps {
	return {
		fetchProfile: async (code) => ({
			code: code.toUpperCase(),
			displayName: code.toUpperCase() === VIEWER_CODE ? 'Tamsin Vale' : 'Oren Quill',
			city: null,
			region: null,
			genderDivision: null,
			age: null,
			picture: null
		}),
		engineVersion: noVersion,
		fetchRatings: async () => ({ demonstration: true, ratings: [] }),
		...more
	};
}

function views(
	partnerFetch: PartnerStatsFetcher = async () => PARTNERS,
	h2hFetch: HeadToHeadFetcher = async () => HEAD_TO_HEAD
) {
	return {
		partners: new PartnerStatsView(partnerFetch),
		headToHead: new HeadToHeadView({ viewer: async () => VIEWER_CODE, fetch: h2hFetch })
	};
}

const h2h = () => page.getByRole('region', { name: 'Your record' });
const partnersSection = () => page.getByRole('region', { name: 'Partners' });

describe('PlayerProfile your record', () => {
	it('shows the rating history, Stats, Your record and the rest, in that order', async () => {
		// Stats' format switcher drives the chart, so nothing sits between them (frontend#398).
		const history = createRawSnippet(() => ({
			render: () => '<h2 data-testid="history">Rating history</h2>'
		}));
		const children = createRawSnippet(() => ({
			render: () => '<h2 data-testid="below">Matches</h2>'
		}));
		const screen = await render(PlayerProfile, {
			detail: PlayerDetail,
			code: PROFILE_CODE,
			deps: deps(),
			stats: new PlayerStatsView(async () => STATS),
			...views(),
			history,
			children
		});
		await expect.element(h2h()).toBeVisible();
		const headings = screen
			.getByRole('heading', { level: 2 })
			.elements()
			.map((heading) => heading.textContent?.trim());
		expect(headings).toEqual(['Rating history', 'Stats', 'Your record', 'Matches']);
	});

	it('shows Your record right after Stats when there is no rating history', async () => {
		const screen = await render(PlayerProfile, {
			detail: PlayerDetail,
			code: PROFILE_CODE,
			deps: deps(),
			stats: new PlayerStatsView(async () => STATS),
			...views()
		});
		await expect.element(h2h()).toBeVisible();
		const headings = screen
			.getByRole('heading', { level: 2 })
			.elements()
			.map((heading) => heading.textContent?.trim());
		expect(headings).toEqual(['Stats', 'Your record']);
	});

	it('waits for the partners and your record before it shows the player', async () => {
		let answerPartners!: (value: PartnerStats | null) => void;
		let answerH2h!: (value: HeadToHead | null) => void;
		const screen = await render(PlayerProfile, {
			detail: PlayerDetail,
			code: PROFILE_CODE,
			deps: deps(),
			...views(
				() => new Promise((resolve) => (answerPartners = resolve)),
				() => new Promise((resolve) => (answerH2h = resolve))
			)
		});
		await expect.element(screen.getByText('Loading this player…')).toBeVisible();
		await expect.poll(() => answerH2h).toBeTypeOf('function');
		answerPartners(null);
		await new Promise((resolve) => setTimeout(resolve, 50));
		await expect.element(screen.getByText('Loading this player…')).toBeVisible();
		answerH2h(null);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: 'Oren Quill' }))
			.toBeVisible();
		await expect.element(h2h()).not.toBeInTheDocument();
		await expect.element(partnersSection()).not.toBeInTheDocument();
		expect(screen.container.textContent).not.toMatch(/partner|your record|private|hidden/i);
	});

	it("loads both again on the page's Try again", async () => {
		const fetchProfile = vi
			.fn<PlayerProfileDeps['fetchProfile']>()
			.mockRejectedValueOnce(
				new AppError({ kind: 'server', status: 500, code: 'x', message: 'x', fields: {} })
			)
			.mockImplementation(deps().fetchProfile);
		const partnerFetch = vi.fn<PartnerStatsFetcher>(async () => PARTNERS);
		const h2hFetch = vi.fn<HeadToHeadFetcher>(async () => HEAD_TO_HEAD);
		await render(PlayerProfile, {
			detail: PlayerDetail,
			code: PROFILE_CODE,
			deps: deps({ fetchProfile }),
			...views(partnerFetch, h2hFetch)
		});
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(h2h()).toBeVisible();
		expect(partnerFetch).toHaveBeenCalledTimes(2);
		expect(h2hFetch).toHaveBeenCalledTimes(2);
	});

	it('shows no record and no Partners on your own profile', async () => {
		const h2hFetch = vi.fn<HeadToHeadFetcher>(async () => HEAD_TO_HEAD);
		await render(PlayerProfile, {
			detail: PlayerDetail,
			code: VIEWER_CODE.toLowerCase(),
			deps: deps(),
			...views(async () => PARTNERS, h2hFetch)
		});
		await expect.element(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect.element(partnersSection()).not.toBeInTheDocument();
		await expect.element(h2h()).not.toBeInTheDocument();
		expect(h2hFetch).not.toHaveBeenCalled();
	});
});
