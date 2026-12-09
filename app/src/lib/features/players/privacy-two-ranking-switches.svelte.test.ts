import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings } from './types.js';

// The backend dropped `division_ranking_visibility` (backend 46164794): only singles and
// doubles have rankings, so Rankings keeps two switches. Made-up player.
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

describe('the Rankings section', () => {
	it('has two switches, the main one and the area one', async () => {
		const screen = await render(VisibilitySettings, {
			deps: {
				fetchMySettings: async () => structuredClone(START),
				updateMySettings: vi.fn(async () => structuredClone(START))
			}
		});
		const rankings = screen.getByRole('region', { name: 'Rankings' });
		await expect
			.element(rankings.getByRole('switch', { name: 'Appear in rankings' }))
			.toBeVisible();
		const names = rankings
			.getByRole('switch')
			.elements()
			.map((element) => element.getAttribute('id'));
		expect(names).toEqual(['privacy-ranking', 'privacy-area_ranking']);
		await expect
			.element(screen.getByRole('switch', { name: /men's and women's doubles/ }))
			.not.toBeInTheDocument();
	});
});
