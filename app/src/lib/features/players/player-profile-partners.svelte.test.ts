import { describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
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

// The Partners and Head-to-head sections on a Ratings and stats page. Made-up players and records.

function deps(more: Partial<PlayerProfileDeps> = {}): PlayerProfileDeps {
	return {
		fetchProfile: async (code) => ({
			code: code.toUpperCase(),
			displayName: code.toUpperCase() === VIEWER_CODE ? 'Tamsin Vale' : 'Oren Quill',
			city: null,
			region: null,
			genderDivision: null,
			ageGroup: null
		}),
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

const h2h = () => page.getByRole('region', { name: 'Head-to-head' });
const partnersSection = () => page.getByRole('region', { name: 'Partners' });

describe('PlayerProfile partners and head-to-head', () => {
	it('shows the rating history, Stats, Partners, Head-to-head and the rest, in that order', async () => {
		// Stats' format switcher drives the chart, so nothing sits between them (frontend#398).
		const history = createRawSnippet(() => ({
			render: () => '<h2 data-testid="history">Rating history</h2>'
		}));
		const children = createRawSnippet(() => ({
			render: () => '<h2 data-testid="below">Matches</h2>'
		}));
		const screen = await render(PlayerProfile, {
			detail: true,
			code: PROFILE_CODE,
			deps: deps(),
			stats: new PlayerStatsView(async () => STATS),
			...views(),
			history,
			children
		});
		await expect.element(partnersSection()).toBeVisible();
		const headings = screen
			.getByRole('heading', { level: 2 })
			.elements()
			.map((heading) => heading.textContent?.trim());
		expect(headings).toEqual(['Rating history', 'Stats', 'Partners', 'Head-to-head', 'Matches']);
	});

	it('shows Partners and Head-to-head right after Stats when there is no rating history', async () => {
		const screen = await render(PlayerProfile, {
			detail: true,
			code: PROFILE_CODE,
			deps: deps(),
			stats: new PlayerStatsView(async () => STATS),
			...views()
		});
		await expect.element(partnersSection()).toBeVisible();
		const headings = screen
			.getByRole('heading', { level: 2 })
			.elements()
			.map((heading) => heading.textContent?.trim());
		expect(headings).toEqual(['Stats', 'Partners', 'Head-to-head']);
	});

	it('waits for the partners and the head-to-head before it shows the player', async () => {
		let answerPartners!: (value: PartnerStats | null) => void;
		let answerH2h!: (value: HeadToHead | null) => void;
		const screen = await render(PlayerProfile, {
			detail: true,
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
		expect(screen.container.textContent).not.toMatch(/partner|head-to-head|private|hidden/i);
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
			detail: true,
			code: PROFILE_CODE,
			deps: deps({ fetchProfile }),
			...views(partnerFetch, h2hFetch)
		});
		await page.getByRole('button', { name: 'Try again' }).click();
		await expect.element(h2h()).toBeVisible();
		await expect.element(partnersSection()).toBeVisible();
		expect(partnerFetch).toHaveBeenCalledTimes(2);
		expect(h2hFetch).toHaveBeenCalledTimes(2);
	});

	it('shows Partners and no Head-to-head on your own profile', async () => {
		const h2hFetch = vi.fn<HeadToHeadFetcher>(async () => HEAD_TO_HEAD);
		await render(PlayerProfile, {
			detail: true,
			code: VIEWER_CODE.toLowerCase(),
			deps: deps(),
			...views(async () => PARTNERS, h2hFetch)
		});
		await expect.element(partnersSection()).toBeVisible();
		await expect.element(h2h()).not.toBeInTheDocument();
		expect(h2hFetch).not.toHaveBeenCalled();
	});

	it('drops a late answer for an earlier player', async () => {
		const answers: Record<string, (value: PartnerStats) => void> = {};
		const parts = views((code) => new Promise((resolve) => (answers[code] = resolve)));
		const screen = await render(PlayerProfile, {
			code: PROFILE_CODE,
			deps: deps(),
			...parts,
			detail: true
		});
		await expect.poll(() => answers[PROFILE_CODE]).toBeTypeOf('function');
		await screen.rerender({ code: VIEWER_CODE, deps: deps(), ...parts, detail: true });
		await expect.poll(() => answers[VIEWER_CODE]).toBeTypeOf('function');
		answers[VIEWER_CODE]({ partners: [] });
		await expect
			.element(partnersSection().getByText('No counted doubles matches yet.'))
			.toBeVisible();
		answers[PROFILE_CODE](PARTNERS);
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(partnersSection().getByRole('listitem').elements()).toHaveLength(0);
	});
});
