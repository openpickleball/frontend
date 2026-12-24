import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { myCode } from './my-code.svelte.js';
import VisibilitySettings from './visibility-settings.svelte';
import type { MySettings, MySettingsChange, Visibility } from './types.js';

// The gender and age switches on Profile > Privacy (frontend#404 and #560,
// backend ADR 0080 and ADR 0132). Made-up players only.

const DIVISION_NOTE =
	"Man or woman. Hiding it also hides your mixed, men's and women's doubles ratings on your profile. Rankings follow your ranking settings.";
const BY_GENDER =
	'While this is hidden, the community chart by gender leaves you out, from its next update.';
const DIVISION_LOCKED_NOTE =
	"Man or woman. You can show it from age 18. While it is hidden, so are your mixed, men's and women's doubles ratings.";
const AGE_NOTE =
	'Your age in years, never your birth month or year. While this is hidden, the community chart by age leaves you out, from its next update.';
const UNDER_18_NOTE =
	"Other players can't see your age until you turn 18. This choice applies from then.";

function settings(
	division: Visibility,
	age: Visibility,
	{ nameLocked = false }: { nameLocked?: boolean } = {}
): MySettings {
	const fallback: Visibility = nameLocked ? 'private' : 'signed_in';
	return {
		displayName: nameLocked ? 'Fern M.' : 'Fern Mock',
		nameLocked,
		pictureRelevant: false,
		privacy: {
			stats: fallback,
			home_club: fallback,
			city_region: fallback,
			gender_division: division,
			age_group: age,
			search: fallback,
			ranking: fallback,
			area_ranking: fallback,
			picture: fallback,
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

describe('the gender switch', () => {
	it('is on with "Signed-in players" and the doubles note when shown', async () => {
		const { screen } = await renderWith(settings('signed_in', 'signed_in'));
		const division = screen.getByRole('switch', { name: 'Gender' });
		await expect.element(division).toBeChecked();
		await expect
			.element(division)
			.toHaveAccessibleDescription(`Signed-in players ${DIVISION_NOTE} ${BY_GENDER}`);
	});

	it('is off with "Only me" and the same note when hidden', async () => {
		const { screen } = await renderWith(settings('private', 'signed_in'));
		const division = screen.getByRole('switch', { name: 'Gender' });
		await expect.element(division).not.toBeChecked();
		await expect
			.element(division)
			.toHaveAccessibleDescription(`Only me ${DIVISION_NOTE} ${BY_GENDER}`);
	});

	it('saves each way, and shows what the backend holds', async () => {
		const { screen, updateMySettings } = await renderWith(settings('signed_in', 'signed_in'));
		const division = screen.getByRole('switch', { name: 'Gender' });
		await division.click();
		await expect.element(division).not.toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({
			privacy: { gender_division: 'private' }
		});
		await expect
			.element(division)
			.toHaveAccessibleDescription(`Only me ${DIVISION_NOTE} ${BY_GENDER}`);
		await division.click();
		await expect.element(division).toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({
			privacy: { gender_division: 'signed_in' }
		});
		// The age switch is untouched.
		await expect.element(screen.getByRole('switch', { name: 'Age', exact: true })).toBeChecked();
	});

	it("puts the switch back and shows the backend's message when the save fails", async () => {
		const message = 'Select a valid choice.';
		const { screen } = await renderWith(
			settings('signed_in', 'signed_in'),
			vi.fn(async () => {
				throw new AppError({
					kind: 'validation',
					status: 422,
					code: 'validation_error',
					message: 'Please check the highlighted fields.',
					fields: { 'privacy.gender_division_visibility': [message] }
				});
			})
		);
		const division = screen.getByRole('switch', { name: 'Gender' });
		await division.click();
		await expect.element(screen.getByText(message)).toBeVisible();
		await expect.element(division).toBeChecked();
	});
});

describe('the age switch', () => {
	it('says the age is in years, never the birth month or year, when shown', async () => {
		const { screen } = await renderWith(settings('signed_in', 'signed_in'));
		const age = screen.getByRole('switch', { name: 'Age', exact: true });
		await expect.element(age).toBeChecked();
		await expect.element(age).toHaveAccessibleDescription(`Signed-in players ${AGE_NOTE}`);
	});

	it('is off with "Only me" when hidden', async () => {
		const { screen } = await renderWith(settings('signed_in', 'private'));
		const age = screen.getByRole('switch', { name: 'Age', exact: true });
		await expect.element(age).not.toBeChecked();
		await expect.element(age).toHaveAccessibleDescription(`Only me ${AGE_NOTE}`);
	});

	it('saves each way', async () => {
		const { screen, updateMySettings } = await renderWith(settings('signed_in', 'private'));
		const age = screen.getByRole('switch', { name: 'Age', exact: true });
		await age.click();
		await expect.element(age).toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { age_group: 'signed_in' } });
		await age.click();
		await expect.element(age).not.toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { age_group: 'private' } });
		await expect.element(screen.getByRole('switch', { name: 'Gender' })).toBeChecked();
	});

	it('comes after the gender, and both come before current ratings', async () => {
		const { screen } = await renderWith(settings('signed_in', 'signed_in'));
		await expect.element(screen.getByRole('switch', { name: 'Age', exact: true })).toBeVisible();
		const names = screen
			.getByRole('switch')
			.elements()
			.map((element) => element.id);
		expect(names.slice(-5, -2)).toEqual([
			'privacy-gender_division',
			'privacy-age_group',
			'privacy-search'
		]);
		const rating = screen.getByTestId('privacy-history-fixed').element();
		const age = screen.getByRole('switch', { name: 'Age', exact: true }).element();
		expect(age.compareDocumentPosition(rating) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});
});

describe('a player aged 13 to 17 (the backend locks the name)', () => {
	it('starts both off, and says no other player sees the age until 18', async () => {
		const { screen } = await renderWith(settings('private', 'private', { nameLocked: true }));
		const age = screen.getByRole('switch', { name: 'Age', exact: true });
		await expect.element(age).not.toBeChecked();
		await expect.element(age).toBeEnabled();
		await expect.element(age).toHaveAccessibleDescription(`Only me ${UNDER_18_NOTE}`);
		await expect.element(screen.getByText(AGE_NOTE)).not.toBeInTheDocument();
		// The backend won't show the gender before 18 (ADR 0097), so it is locked off.
		const division = screen.getByRole('switch', { name: 'Gender' });
		await expect.element(division).not.toBeChecked();
		await expect.element(division).toBeDisabled();
		await expect.element(division).toHaveAccessibleDescription(`Only me ${DIVISION_LOCKED_NOTE}`);
	});

	it('can still change the age setting, and hide a gender they show', async () => {
		const { screen, updateMySettings } = await renderWith(
			settings('private', 'private', { nameLocked: true })
		);
		const age = screen.getByRole('switch', { name: 'Age', exact: true });
		await age.click();
		await expect.element(age).toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { age_group: 'signed_in' } });
		await expect.element(age).toHaveAccessibleDescription(`Signed-in players ${UNDER_18_NOTE}`);
	});

	it('can hide a gender shown before the lock, which then stays off', async () => {
		const { screen, updateMySettings } = await renderWith(
			settings('signed_in', 'private', { nameLocked: true })
		);
		const division = screen.getByRole('switch', { name: 'Gender' });
		await expect.element(division).toBeEnabled();
		await expect
			.element(division)
			.toHaveAccessibleDescription(`Signed-in players ${DIVISION_NOTE}`);
		await division.click();
		await expect.element(division).not.toBeChecked();
		expect(updateMySettings).toHaveBeenLastCalledWith({ privacy: { gender_division: 'private' } });
		await expect.element(division).toBeDisabled();
	});
});
