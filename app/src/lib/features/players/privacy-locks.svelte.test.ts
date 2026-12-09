import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings, MySettingsChange, Visibility } from './types.js';

// The before-18 locks on Profile > Privacy (backend ADR 0097, `_WIDEN_FROM_18_MESSAGES`): Player
// search, City and region, Gender division and Appear in rankings. Made-up players only.

const LOCKED = ['Player search', 'City and region', 'Gender division', 'Appear in rankings'];

function settings(nameLocked: boolean, value: Visibility = nameLocked ? 'private' : 'signed_in') {
	return {
		displayName: nameLocked ? 'Wren M.' : 'Wren Mock',
		nameLocked,
		pictureRelevant: false,
		privacy: {
			stats: value,
			home_club: value,
			city_region: value,
			gender_division: value,
			age_group: value,
			search: value,
			ranking: value,
			area_ranking: value,
			picture: value,
			name: nameLocked ? 'first_last_initial' : 'full'
		}
	} satisfies MySettings;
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

beforeEach(() => {
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

afterEach(async () => {
	await page.viewport(1024, 768);
});

describe('a player aged 13 to 17', () => {
	it('gets the four locked settings off and disabled, each saying from when', async () => {
		const { screen } = await renderWith(settings(true));
		for (const name of LOCKED) {
			const row = screen.getByRole('switch', { name });
			await expect.element(row).not.toBeChecked();
			await expect.element(row).toBeDisabled();
			await expect.element(row).toHaveAccessibleDescription(/from age 18/);
		}
		await expect
			.element(screen.getByRole('switch', { name: 'City and region' }))
			.toHaveAccessibleDescription('Only me You can show your city and region from age 18.');
	});

	it('can still change every other setting', async () => {
		const { screen } = await renderWith(settings(true));
		for (const name of ['Stats', 'Home club', 'Age group']) {
			await expect.element(screen.getByRole('switch', { name })).toBeEnabled();
		}
	});

	it('can hide the city and region if they were shown, and then they stay locked', async () => {
		const start = {
			...settings(true),
			privacy: { ...settings(true).privacy, city_region: 'signed_in' as const }
		};
		const { screen, updateMySettings } = await renderWith(start);
		const place = screen.getByRole('switch', { name: 'City and region' });
		await expect.element(place).toBeEnabled();
		await expect.element(place).toHaveAccessibleDescription('Signed-in players');
		await place.click();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { city_region: 'private' } });
		await expect.element(place).toBeDisabled();
	});

	it('works by keyboard: Tab skips the locked switches, Space changes the next one', async () => {
		const { screen, updateMySettings } = await renderWith(settings(true));
		const stats = screen.getByRole('switch', { name: 'Stats' });
		await expect.element(stats).toBeVisible();
		(stats.element() as HTMLElement).focus();
		await userEvent.tab();
		await expect.element(screen.getByRole('switch', { name: 'Home club' })).toHaveFocus();
		await userEvent.tab();
		// City and region and Gender division are locked, so Age group is next.
		await expect.element(screen.getByRole('switch', { name: 'Age group' })).toHaveFocus();
		await userEvent.keyboard(' ');
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { age_group: 'signed_in' } });
		await expect.element(screen.getByRole('switch', { name: 'Age group' })).toBeChecked();
	});

	it('fits 320px wide with no sideways scroll', async () => {
		await page.viewport(320, 640);
		const { screen } = await renderWith(settings(true));
		await expect.element(screen.getByRole('switch', { name: 'Appear in rankings' })).toBeVisible();
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
		for (const name of LOCKED) {
			const box = screen.getByRole('switch', { name }).element().getBoundingClientRect();
			expect(box.right).toBeLessThanOrEqual(320);
		}
	});
});

describe("the backend's refusal of a widening before 18", () => {
	it.each([
		[
			'City and region',
			'city_region_visibility',
			'Your city and region can be shown to other players only from age 18.'
		],
		[
			'Gender division',
			'gender_division_visibility',
			'Your gender division can be shown to other players only from age 18.'
		],
		['Appear in rankings', 'ranking_visibility', 'You can appear in rankings only from age 18.']
	])('shows for %s, and the switch goes back', async (name, field, message) => {
		// The settings were read before a lock the backend now applies, so the switch is usable.
		const start = settings(false, 'private');
		const { screen } = await renderWith(
			start,
			vi.fn(async () => {
				throw new AppError({
					kind: 'validation',
					status: 422,
					code: 'validation_error',
					message: 'Please check the highlighted fields.',
					fields: { [`privacy.${field}`]: [message] }
				});
			})
		);
		const row = screen.getByRole('switch', { name });
		await row.click();
		await expect.element(screen.getByText(message)).toBeVisible();
		await expect.element(row).not.toBeChecked();
	});
});
