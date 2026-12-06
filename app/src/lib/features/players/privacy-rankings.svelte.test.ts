import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings, MySettingsChange, Visibility } from './types.js';

// The ranking switches on Profile > Privacy (frontend#272, backend#436). Made-up players only.

function settings(
	ranking: Visibility,
	{
		cityRegion = 'signed_in',
		nameLocked = false
	}: { cityRegion?: Visibility; nameLocked?: boolean } = {}
): MySettings {
	const fallback: Visibility = nameLocked ? 'private' : 'signed_in';
	return {
		displayName: nameLocked ? 'Fern M.' : 'Fern Mock',
		nameLocked,
		privacy: {
			stats: fallback,
			home_club: fallback,
			city_region: cityRegion,
			gender_division: fallback,
			age_group: fallback,
			search: fallback,
			ranking,
			area_ranking: ranking,
			division_ranking: ranking,
			name: nameLocked ? 'first_last_initial' : 'full'
		}
	};
}

/** A fake backend for `PATCH me/player` that keeps what it is sent. */
function backend(start: MySettings) {
	let held = structuredClone(start);
	return vi.fn(async (change: MySettingsChange): Promise<MySettings> => {
		held = { ...held, privacy: { ...held.privacy, ...change.privacy } };
		return structuredClone(held);
	});
}

async function renderWith(start: MySettings) {
	const updateMySettings = backend(start);
	const screen = await render(VisibilitySettings, {
		deps: { fetchMySettings: async () => structuredClone(start), updateMySettings }
	});
	return { screen, updateMySettings };
}

const MAIN = 'Appear in rankings';
const AREA = 'Appear in rankings for my area';
const DIVISION = "Appear in men's and women's doubles rankings";

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

describe('the ranking switches', () => {
	it('say that leaving a ranking changes no rating and hides no match', async () => {
		const { screen } = await renderWith(settings('signed_in'));
		await expect.element(screen.getByRole('heading', { level: 2, name: 'Rankings' })).toBeVisible();
		await expect
			.element(
				screen.getByText(/Leaving a ranking doesn't change your rating or hide your matches/)
			)
			.toBeVisible();
	});

	it('are on and say Listed for an adult who is in', async () => {
		const { screen } = await renderWith(settings('signed_in'));
		for (const name of [MAIN, AREA, DIVISION]) {
			const row = screen.getByRole('switch', { name });
			await expect.element(row).toBeChecked();
			await expect.element(row).toBeEnabled();
			await expect.element(row).toHaveAccessibleDescription(/^Listed /);
		}
	});

	it('save each switch with its backend field', async () => {
		const { screen, updateMySettings } = await renderWith(settings('signed_in'));
		await screen.getByRole('switch', { name: AREA }).click();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { area_ranking: 'private' } });
		await screen.getByRole('switch', { name: DIVISION }).click();
		expect(updateMySettings).toHaveBeenLastCalledWith({
			privacy: { division_ranking: 'private' }
		});
		await screen.getByRole('switch', { name: MAIN }).click();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { ranking: 'private' } });
	});

	it('disable the other two while the main switch is off', async () => {
		const { screen } = await renderWith(settings('signed_in'));
		await screen.getByRole('switch', { name: MAIN }).click();
		const area = screen.getByRole('switch', { name: AREA });
		await expect.element(area).toBeDisabled();
		await expect
			.element(area)
			.toHaveAccessibleDescription('Left out Off while you appear in no rankings.');
	});

	it('ask for City and region when it is private', async () => {
		const { screen } = await renderWith(settings('signed_in', { cityRegion: 'private' }));
		const area = screen.getByRole('switch', { name: AREA });
		// The backend never lists the player in an area ranking now, so the status says so. The
		// switch still shows the saved setting.
		await expect.element(area).toBeChecked();
		await expect
			.element(area)
			.toHaveAccessibleDescription('Left out Turn on City and region above to appear in these.');
	});

	it('say Left out for a player aged 13 to 17 even with the settings on, and keep the switches', async () => {
		const start = settings('signed_in', { nameLocked: true });
		const { screen } = await renderWith(start);
		for (const name of [MAIN, AREA, DIVISION]) {
			const row = screen.getByRole('switch', { name });
			await expect.element(row).toBeChecked();
			await expect.element(row).toHaveAccessibleDescription(/^Left out /);
		}
		// A stored "on" can still be turned off: only widening is locked.
		await expect.element(screen.getByRole('switch', { name: MAIN })).toBeEnabled();
		await expect
			.element(screen.getByRole('switch', { name: MAIN }))
			.toHaveAccessibleDescription(/You stay out of rankings until you turn 18\./);
	});

	it('lock the main switch off for a player aged 13 to 17, and say until when', async () => {
		const { screen } = await renderWith(settings('private', { nameLocked: true }));
		const main = screen.getByRole('switch', { name: MAIN });
		await expect.element(main).toBeDisabled();
		await expect.element(main).not.toBeChecked();
		await expect
			.element(main)
			.toHaveAccessibleDescription(
				'Left out Rankings list players by rating, with their name and OPEN Code. You stay out of rankings until you turn 18.'
			);
	});
});
