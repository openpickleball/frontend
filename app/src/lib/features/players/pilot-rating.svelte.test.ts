/**
 * The labels on a player's pages (frontend#911): "your" only on your own
 * view, never on another player's page, in the preview, or before the app knows whose page it is.
 * Made-up players and numbers.
 */
import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import { PILOT_ANY, PILOT_OWN, labelSays } from '#lib/ui/demonstration-badge/testing.js';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import EveryChange from './every-change.svelte';
import { FormatPick } from './format-pick.svelte.js';
import { GroupStandingView } from './group-standing-view.svelte.js';
import { PEAKS, loadedPeaks } from './highest-rating-testing.js';
import HighestRating from './highest-rating.svelte';
import { cardRating } from './player-card-testing.js';
import PlayerDetail from './player-detail.svelte';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import PlayerRatingHistory from './player-rating-history.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { recapOf } from './season-recap-testing.js';
import { SeasonRecapView } from './season-recap-view.svelte.js';
import SeasonRecapPage from './season-recap.svelte';
import { STATS } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { RatingChange } from './types.js';

const OREN = buildCode('player', '9HJD3XK');
const TAMSIN = buildCode('player', '4RWN8TQ');

const deps = (demonstration = true): PlayerProfileDeps => ({
	fetchProfile: async (code) => ({
		code,
		displayName: 'Oren Quill',
		city: null,
		region: null,
		genderDivision: null,
		age: null,
		picture: null
	}),
	fetchRatings: async () => ({
		demonstration,
		ratings: [cardRating({ demonstration, percentile: 64 })]
	}),
	engineVersion: async () => null
});

/** Whose page it is, as the route's `pageOwner` says it. */
const owner = (more: object = {}) => ({
	held: 'ready' as const,
	preview: false,
	yours: false,
	viewAs: undefined,
	errorCode: null,
	errorKind: null,
	retry: async () => {},
	...more
});
const PREVIEW = { preview: true, viewAs: 'signed_in' as const };

describe('Current ratings', () => {
	it.each([
		['your own Home', { own: true }, PILOT_OWN],
		["another player's page", { owner: owner() }, PILOT_ANY],
		['the preview of your own profile', { owner: owner(PREVIEW) }, PILOT_ANY],
		['a page with no word on whose it is', {}, PILOT_ANY]
	])('has the right explanation on %s', async (_, props, text) => {
		await render(PlayerProfile, { code: OREN, deps: deps(), ...props });
		expect(await labelSays('Current ratings')).toBe(text);
	});

	it('has no label when the backend says the ratings are no demonstration', async () => {
		await render(PlayerProfile, { code: OREN, deps: deps(false), own: true });
		await expect.element(page.getByText('3.62', { exact: true })).toBeVisible();
		expect(document.body.textContent).not.toMatch(/pilot|demonstration/i);
	});
});

describe('the Insights page', () => {
	const open = (whose: object, standing: GroupStandingView | false) =>
		render(PlayerProfile, {
			code: OREN,
			deps: deps(),
			detail: PlayerDetail,
			pageName: 'Insights',
			pick: new FormatPick(),
			stats: new PlayerStatsView(async () => STATS),
			standing,
			owner: owner(whose)
		});

	it('says "your" at Where you stand and Stats on your own view', async () => {
		await open({ yours: true }, new GroupStandingView());
		expect(await labelSays('Where you stand')).toBe(PILOT_OWN);
		expect(await labelSays('Stats')).toBe(PILOT_OWN);
	});

	it.each([
		["another player's page", {}],
		['the preview', PREVIEW]
	])('does not say "your" at Stats on %s', async (_, whose) => {
		await open(whose, false);
		expect(await labelSays('Stats')).toBe(PILOT_ANY);
	});
});

describe('Rating history and All changes', () => {
	const change: RatingChange = {
		format: 'doubles',
		kind: 'live_update',
		value: 3.3,
		reliability: 60,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: '2026-11-09T09:00:00Z',
		match: null,
		delta: 0.04
	};
	async function loaded() {
		const series = new RatingHistorySeries(async () => ({ items: [change], count: 1 }));
		await series.load(OREN);
		return series;
	}

	it.each([
		['your own view', OREN, PILOT_OWN],
		["another player's page", TAMSIN, PILOT_ANY],
		// The route gives null both in the preview and while it doesn't know whose page it is.
		['the preview', null, PILOT_ANY]
	])('has the right explanation on %s', async (_, mine, text) => {
		const series = await loaded();
		const { unmount } = await render(PlayerRatingHistory, { series, player: OREN, mine });
		expect(await labelSays('Rating history')).toBe(text);
		await unmount();
		await render(EveryChange, { series, format: 'doubles', linkMatches: mine === OREN });
		expect(await labelSays('All changes')).toBe(text);
	});
});

it.each([
	[true, PILOT_OWN],
	[false, PILOT_ANY]
])('Highest rating says "your" only on your own view: %s', async (yours, text) => {
	await render(HighestRating, { view: await loadedPeaks(PEAKS), format: 'doubles', yours });
	expect(await labelSays('Highest rating')).toBe(text);
});

it('says "your" on the season recap, which is only ever yours', async () => {
	const view = new SeasonRecapView(async () => recapOf());
	await view.load(OREN, 2026);
	await render(SeasonRecapPage, { view, years: [2026, 2025], year: 2026, onyear: () => {} });
	expect(await labelSays('Your ratings in 2026')).toBe(PILOT_OWN);
});
