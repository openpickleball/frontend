import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PlayerDetail from './player-detail.svelte';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { HEAD_TO_HEAD, PROFILE_CODE, VIEWER_CODE } from './partner-stats-testing.js';
import { HeadToHeadView, type HeadToHeadFetcher } from './partner-stats.svelte.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// Review round 1, finding 2: a profile given a head-to-head and no partner list loaded the record
// and waited for it, then showed nothing. Made-up players and records.

const deps: PlayerProfileDeps = {
	fetchProfile: async (code) => ({
		code,
		displayName: 'Oren Quill',
		city: null,
		region: null,
		genderDivision: null,
		age: null,
		picture: null
	}),
	engineVersion: noVersion,
	fetchRatings: async () => ({ demonstration: true, ratings: [] })
};

describe('PlayerProfile with your record and no partner list', () => {
	it('shows the record it loaded, with no partner group', async () => {
		const fetch = vi.fn<HeadToHeadFetcher>(async () => HEAD_TO_HEAD);
		const headToHead = new HeadToHeadView({ viewer: async () => VIEWER_CODE, fetch });
		await render(PlayerProfile, { code: PROFILE_CODE, deps, headToHead, detail: PlayerDetail });
		const section = page.getByRole('region', { name: 'Your record' });
		await expect.element(section).toBeVisible();
		expect(fetch).toHaveBeenCalledTimes(1);
		await expect
			.element(section.getByRole('group', { name: 'You against Oren Quill' }))
			.toBeVisible();
		await expect
			.element(section.getByRole('group', { name: 'You with Oren Quill as partner' }))
			.not.toBeInTheDocument();
	});
});
