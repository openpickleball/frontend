import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { PlaceSearch, type Place } from '#lib/features/places/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile } from './types.js';

// Made-up details and places.
const SAVED: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: null,
	pictureUploadAllowed: false
};
const BRINDLEWICK: Place = {
	city: 'Brindlewick',
	region: 'Ostmere',
	country: 'Nowhere',
	label: 'Brindlewick, Ostmere, Nowhere'
};
const TOO_LONG = 'Ensure this value has at most 100 characters (it has 120).';

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'fern@example.com' });
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
});

afterEach(() => {
	myCode.reset();
	session.reset();
});

/** Pick Brindlewick with the keyboard, then press Enter in the field to save. */
async function saveFromField(answer: Promise<MyProfile>) {
	const updateMyPlace = vi.fn(() => answer);
	const screen = await render(ProfileDetails, {
		deps: { fetchMyProfile: async () => SAVED, updateMyPlace },
		places: new PlaceSearch({ search: async () => [BRINDLEWICK], delay: 0 })
	});
	const city = screen.getByRole('combobox', { name: 'City' });
	await city.click();
	await userEvent.keyboard('{Control>}a{/Control}Br');
	await expect.element(screen.getByRole('option', { name: BRINDLEWICK.label })).toBeVisible();
	await userEvent.keyboard('{ArrowDown}{Enter}');
	await expect.element(city).toHaveValue(BRINDLEWICK.label);
	await expect.element(city).toHaveFocus();
	await userEvent.keyboard('{Enter}');
	await vi.waitFor(() => expect(updateMyPlace).toHaveBeenCalledTimes(1));
	return { screen, city };
}

describe('ProfileDetails: Enter in the City field saves and keeps the player there', () => {
	it('puts focus back on the field once the save is done', async () => {
		let finish!: (value: MyProfile) => void;
		const { city } = await saveFromField(
			new Promise<MyProfile>((resolve) => {
				finish = resolve;
			})
		);
		finish({ ...SAVED, city: 'Brindlewick', region: 'Ostmere' });
		await expect.element(city).toBeEnabled();
		await expect.element(city).toHaveValue('Brindlewick, Ostmere');
		await expect.element(city).toHaveFocus();
	});

	it('puts focus back on the field with its 422 message', async () => {
		let refuse!: (error: unknown) => void;
		const { city } = await saveFromField(
			new Promise<MyProfile>((_, reject) => {
				refuse = reject;
			})
		);
		refuse(
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'x',
				message: 'Please check the highlighted fields.',
				fields: { city: [TOO_LONG] }
			})
		);
		await expect.element(city).toHaveAccessibleDescription(TOO_LONG);
		await expect.element(city).toHaveFocus();
	});
});
