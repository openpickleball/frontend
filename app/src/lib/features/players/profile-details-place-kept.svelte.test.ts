/**
 * Review defect: the city field took the backend's place again whenever the profile changed, and
 * a picture change changes it. Text typed and not saved was lost when the player added, changed
 * or removed a picture. The field takes the backend's place only after the read and a place save.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { PlaceSearch } from '#lib/features/places/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile } from './types.js';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

// Made-up details. The picture URLs are not API routes, so nothing goes to the dev proxy.
const SAVED: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: { small: '/made-up/picture-128.png', large: '/made-up/picture-512.png' },
	pictureUploadAllowed: true
};
const TYPED = 'Brindle';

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

describe('ProfileDetails: a picture change keeps the typed city', { timeout: 30_000 }, () => {
	it('keeps unsaved text in the city field after the picture is removed', async () => {
		const screen = await render(ProfileDetails, {
			deps: {
				fetchMyProfile: async () => SAVED,
				removeMyPicture: async () => {},
				showPicture: () => {}
			},
			emailDeps: { fetchPending: async () => null },
			places: new PlaceSearch({ search: async () => [], delay: 0 })
		});
		const city = screen.getByRole('combobox', { name: 'City' });
		await city.fill(TYPED);
		await screen.getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await ask.getByRole('button', { name: 'Remove' }).click();
		await expect.element(ask).not.toBeInTheDocument();
		await expect.element(screen.getByRole('button', { name: 'Add a picture' })).toBeVisible();
		await expect.element(city).toHaveValue(TYPED);
	});
});
