import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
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
const NOT_LISTED = 'Choose your city from the list, or clear the field.';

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

async function setup(error: AppError) {
	const updateMyPlace = vi.fn(async (): Promise<MyProfile> => {
		throw error;
	});
	const screen = await render(ProfileDetails, {
		deps: { fetchMyProfile: async () => SAVED, updateMyPlace },
		places: new PlaceSearch({ search: async () => [BRINDLEWICK], delay: 0 })
	});
	return {
		screen,
		city: screen.getByRole('combobox', { name: 'City' }),
		save: screen.getByRole('button', { name: 'Save' })
	};
}

describe('ProfileDetails: a change to the field clears the last refusal', () => {
	it("drops the backend's city message once another city is picked", async () => {
		const { screen, city, save } = await setup(
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'x',
				message: 'Please check the highlighted fields.',
				fields: { city: [TOO_LONG] }
			})
		);
		await save.click();
		await expect.element(city).toHaveAccessibleDescription(TOO_LONG);

		await city.fill('Br');
		await screen.getByRole('option', { name: BRINDLEWICK.label }).click();
		await expect.element(city).toHaveValue(BRINDLEWICK.label);
		await expect.element(city).not.toHaveAttribute('aria-invalid', 'true');
		await expect.element(screen.getByText(TOO_LONG)).not.toBeInTheDocument();
	});

	it("does not bring the backend's message back after the list refusal clears", async () => {
		const { screen, city, save } = await setup(
			new AppError({
				kind: 'validation',
				status: 422,
				code: 'x',
				message: 'Please check the highlighted fields.',
				fields: { city: [TOO_LONG] }
			})
		);
		await save.click();
		await expect.element(city).toHaveAccessibleDescription(TOO_LONG);
		await city.fill('Somewhere');
		// The suggestions open over Save once the search answers. Wait for them, then close them.
		await expect.element(screen.getByRole('option', { name: BRINDLEWICK.label })).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.element(screen.getByRole('option')).not.toBeInTheDocument();
		await save.click();
		await expect.element(city).toHaveAccessibleDescription(NOT_LISTED);

		await city.fill('Br');
		await screen.getByRole('option', { name: BRINDLEWICK.label }).click();
		await expect.element(city).not.toHaveAttribute('aria-invalid', 'true');
		await expect.element(screen.getByText(TOO_LONG)).not.toBeInTheDocument();
	});

	it('drops the form alert once the field changes', async () => {
		const { screen, city, save } = await setup(
			new AppError({
				kind: 'throttled',
				status: 429,
				code: 'x',
				message: 'Too many requests.',
				fields: {},
				retryAfter: 30
			})
		);
		await save.click();
		await expect
			.element(screen.getByText('Too many changes. Try again in 30 seconds.'))
			.toBeVisible();
		await city.fill('Br');
		await expect
			.element(screen.getByText('Too many changes. Try again in 30 seconds.'))
			.not.toBeInTheDocument();
	});
});
