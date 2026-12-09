import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings } from './types.js';

// Leaving rankings also takes the player out of percentiles (backend 46164794,
// `ranking_visibility`), so the intro must not say it "only" keeps them off the list.
// Made-up player.
const START: MySettings = {
	displayName: 'Fern Mock',
	nameLocked: false,
	pictureRelevant: false,
	privacy: {
		stats: 'signed_in',
		home_club: 'signed_in',
		city_region: 'signed_in',
		gender_division: 'signed_in',
		age_group: 'signed_in',
		search: 'signed_in',
		ranking: 'signed_in',
		area_ranking: 'signed_in',
		picture: 'signed_in',
		name: 'full'
	}
};

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

describe('the Rankings intro', () => {
	it('says leaving changes no rating, and never that it only keeps you off the list', async () => {
		const screen = await render(VisibilitySettings, {
			deps: {
				fetchMySettings: async () => structuredClone(START),
				updateMySettings: vi.fn(async () => structuredClone(START))
			}
		});
		const rankings = screen.getByRole('region', { name: 'Rankings' });
		await expect
			.element(
				rankings.getByText("Leaving a ranking doesn't change your rating or hide your matches.", {
					exact: true
				})
			)
			.toBeVisible();
		expect(rankings.element().textContent).not.toMatch(/only keeps you off/);
	});
});
