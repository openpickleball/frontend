/**
 * Review round 2, finding 6. For a player aged 13 to 17 whose stored ranking setting is on and
 * whose city and region are private, the area ranking row said "Turn on City and region above",
 * but that switch is locked until 18. The line must say something true. Made-up player.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings } from './types.js';

const START: MySettings = {
	displayName: 'Wren M.',
	nameLocked: true,
	pictureRelevant: false,
	privacy: {
		stats: 'private',
		home_club: 'private',
		city_region: 'private',
		gender_division: 'private',
		age_group: 'private',
		search: 'private',
		ranking: 'signed_in',
		area_ranking: 'signed_in',
		picture: 'signed_in',
		name: 'first_last_initial'
	}
};

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

describe('the area ranking row for a player aged 13 to 17', () => {
	it('never asks them to turn on the locked City and region switch', async () => {
		const screen = await render(VisibilitySettings, {
			deps: {
				fetchMySettings: async () => structuredClone(START),
				updateMySettings: async () => structuredClone(START)
			}
		});
		const area = screen.getByRole('switch', { name: 'Appear in rankings for my area' });
		await expect.element(area).toBeVisible();
		await expect.element(screen.getByRole('switch', { name: 'City and region' })).toBeDisabled();
		await expect.element(area).not.toHaveAccessibleDescription(/Turn on City and region/);
		await expect
			.element(area)
			.toHaveAccessibleDescription('Left out You can show your city and region from age 18.');
	});
});
