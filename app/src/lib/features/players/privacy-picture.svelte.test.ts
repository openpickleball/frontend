import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings, MySettingsChange, Visibility } from './types.js';

// The Profile picture switch on Profile visibility: only when the player has a picture or may add
// one, on for signed-in players, off for only the player, and locked off for 13 to 17 (backend
// ADR 0107). Made-up players only.

function settings(
	pictureRelevant: boolean,
	nameLocked = false,
	picture: Visibility = nameLocked ? 'private' : 'signed_in'
): MySettings {
	const value: Visibility = nameLocked ? 'private' : 'signed_in';
	return {
		displayName: nameLocked ? 'Wren M.' : 'Wren Mock',
		nameLocked,
		pictureRelevant,
		privacy: {
			stats: value,
			home_club: value,
			city_region: value,
			gender_division: value,
			age_group: value,
			search: value,
			ranking: value,
			area_ranking: value,
			picture,
			name: nameLocked ? 'first_last_initial' : 'full'
		}
	};
}

function backend(start: MySettings) {
	let held = structuredClone(start);
	return vi.fn(async (change: MySettingsChange): Promise<MySettings> => {
		held = { ...held, privacy: { ...held.privacy, ...change.privacy } };
		return structuredClone(held);
	});
}

async function renderWith(start: MySettings, updateMySettings = backend(start)) {
	const screen = await render(VisibilitySettings, {
		deps: { fetchMySettings: async () => structuredClone(start), updateMySettings }
	});
	return { screen, updateMySettings };
}

const SWITCH = { name: 'Profile picture' } as const;

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

describe('the Profile picture switch', () => {
	it('is not there while the player has no picture and may not add one', async () => {
		const { screen } = await renderWith(settings(false));
		await expect.element(screen.getByRole('switch', { name: 'Stats' })).toBeVisible();
		expect(screen.getByRole('switch', SWITCH).elements()).toHaveLength(0);
		expect(screen.getByText('Profile picture').elements()).toHaveLength(0);
	});

	it('shows with the other rows, on for signed-in players, and turns off to only me', async () => {
		const { screen, updateMySettings } = await renderWith(settings(true));
		const row = screen.getByRole('switch', SWITCH);
		await expect.element(row).toBeChecked();
		await expect.element(row).toBeEnabled();
		await expect.element(row).toHaveAccessibleDescription('Signed-in players');
		await row.click();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { picture: 'private' } });
		await expect.element(row).not.toBeChecked();
		await expect.element(row).toHaveAccessibleDescription('Only me');
		await row.click();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { picture: 'signed_in' } });
	});

	it('is locked off for a player aged 13 to 17, saying from when', async () => {
		const { screen } = await renderWith(settings(true, true));
		const row = screen.getByRole('switch', SWITCH);
		await expect.element(row).not.toBeChecked();
		await expect.element(row).toBeDisabled();
		await expect
			.element(row)
			.toHaveAccessibleDescription('Only me You can show your profile picture from age 18.');
	});

	it('lets a player aged 13 to 17 hide a picture that is shown, and then it stays locked', async () => {
		const { screen, updateMySettings } = await renderWith(settings(true, true, 'signed_in'));
		const row = screen.getByRole('switch', SWITCH);
		await expect.element(row).toBeEnabled();
		await row.click();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { picture: 'private' } });
		await expect.element(row).toBeDisabled();
	});
});
