import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { PlaceSearch } from '#lib/features/places/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile } from './types.js';

// The backend no longer stores or sends a legal name (backend 46164794), so the page has no
// row for it. Made-up details.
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

describe('ProfileDetails: no legal name', () => {
	it('shows the fixed details with no Legal name row', async () => {
		const screen = await render(ProfileDetails, {
			deps: {
				fetchMyProfile: async () => SAVED,
				updateMyPlace: async () => SAVED
			},
			emailDeps: { fetchPending: async () => null },
			places: new PlaceSearch({ search: async () => [], delay: 0 })
		});
		await expect.element(screen.getByRole('heading', { name: 'Your details' })).toBeVisible();
		await expect.element(screen.getByText('Birth month and year')).toBeVisible();
		await expect.element(screen.getByText('Legal name')).not.toBeInTheDocument();
	});
});
