import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile } from './types.js';

// Made-up details. A player aged 13 to 17 has the last initial on and locked.
const SAVED: MyProfile = {
	displayName: 'Fern M.',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 2011,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: null,
	pictureUploadAllowed: false
};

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

const nameRow = () => page.getByTestId('profile-name');

describe('ProfileDetails: the Name line', () => {
	it('says the initial stays until 18 for a locked name, then can change in Profile visibility', async () => {
		await render(ProfileDetails, {
			deps: { fetchMyProfile: async () => ({ ...SAVED, nameLocked: true }) }
		});
		await expect
			.element(nameRow())
			.toHaveTextContent(
				'Name Fern M. From your sign-up. Your last name stays as an initial until you turn 18. Then you can change it in Profile visibility.'
			);
		await expect
			.element(nameRow().getByRole('link', { name: 'Profile visibility' }))
			.toHaveAttribute('href', '/profile/privacy');
	});

	it('points an unlocked player to Profile visibility', async () => {
		await render(ProfileDetails, { deps: { fetchMyProfile: async () => SAVED } });
		await expect
			.element(nameRow())
			.toHaveTextContent(
				'Name Fern M. From your sign-up. You choose how your last name shows in Profile visibility.'
			);
		await expect
			.element(nameRow().getByRole('link', { name: 'Profile visibility' }))
			.toHaveAttribute('href', '/profile/privacy');
	});
});
