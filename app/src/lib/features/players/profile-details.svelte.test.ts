import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { PlaceSearch, type Place } from '#lib/features/places/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile, PlaceChange } from './types.js';

// No Toaster is mounted here, so the toast call is what is checked.
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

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
const EMAIL = 'fern@example.com';
const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const NOT_LISTED = 'Choose your city from the list, or clear the field.';

function appError(
	kind: AppError['kind'],
	status: number | null,
	message: string,
	fields: Record<string, string[]> = {},
	retryAfter?: number
): AppError {
	return new AppError({ kind, status, code: 'x', message, fields, retryAfter });
}

function backend() {
	return vi.fn(async (change: PlaceChange): Promise<MyProfile> => ({
		...SAVED,
		city: change.city ?? '',
		region: change.region ?? ''
	}));
}

async function setup(
	deps: Partial<ProfileDeps> = {},
	profile: MyProfile = SAVED,
	suggestions: Place[] = [BRINDLEWICK]
) {
	const updateMyPlace = deps.updateMyPlace ?? backend();
	const search = vi.fn(async () => suggestions);
	const places = new PlaceSearch({ search, delay: 0 });
	const screen = await render(ProfileDetails, {
		deps: { fetchMyProfile: async () => profile, ...deps, updateMyPlace },
		emailDeps: { fetchPending: async () => null },
		places
	});
	const city = screen.getByRole('combobox', { name: 'City' });
	const save = screen.getByRole('button', { name: /^Sav/ });
	return { screen, updateMyPlace, city, save };
}

/** The row for one detail: its title, value and line. */
function row(title: string) {
	return page.getByRole('listitem').filter({ hasText: title }).first();
}

beforeEach(() => {
	vi.mocked(toast).mockClear();
	session.apply({ status: 'signed_in', email: EMAIL });
	myCode.reset();
	myCode.code = CODE;
	myCode.status = 'ready';
});

afterEach(() => {
	myCode.reset();
	session.reset();
});

describe('ProfileDetails: profile picture', () => {
	it('starts with the Profile picture section when the player may add one', async () => {
		const { screen } = await setup({}, { ...SAVED, pictureUploadAllowed: true });
		await expect.element(screen.getByRole('heading', { name: 'Your details' })).toBeVisible();
		const headings = screen.getByRole('heading', { level: 2 }).elements();
		expect(headings[0]?.textContent?.trim()).toBe('Profile picture');
		await expect.element(screen.getByRole('button', { name: 'Add a picture' })).toBeVisible();
	});

	it('has no Profile picture section when there is none to show or add', async () => {
		const { screen } = await setup();
		await expect.element(screen.getByRole('heading', { name: 'Your details' })).toBeVisible();
		await expect
			.element(screen.getByRole('heading', { name: 'Profile picture' }))
			.not.toBeInTheDocument();
	});
});

describe('ProfileDetails: your details', () => {
	it('never says that a player with no password signs in with the address', async () => {
		session.apply({ status: 'signed_in', email: EMAIL, passwordless: true });
		await setup();
		await expect
			.element(row('Email'))
			.toHaveTextContent(
				'Email fern@example.com We send emails about your account to this address. Change email'
			);
		await expect.element(row('Email')).not.toMatchTextContent(/sign in/);
	});

	it('shows every fixed detail as text, with its line', async () => {
		const { screen } = await setup();
		await expect.element(screen.getByRole('heading', { name: 'Your details' })).toBeVisible();
		await expect
			.element(row('Name'))
			.toHaveTextContent(
				'Name Fern Mock From your sign-up. You choose how your last name shows in Profile visibility.'
			);
		await expect
			.element(row('Email'))
			.toHaveTextContent('Email fern@example.com You sign in with this address. Change email');
		await expect
			.element(row('Birth month and year'))
			.toHaveTextContent(
				"Birth month and year March 1990 Set once at sign-up. If it's wrong, delete your account and sign up again."
			);
		await expect
			.element(row('Gender'))
			.toHaveTextContent(
				"Gender Woman Set once at sign-up. If it's wrong, delete your account and sign up again."
			);
		// Only the city is a field.
		expect(screen.getByRole('textbox').elements()).toHaveLength(0);
		expect(screen.getByRole('combobox').elements()).toHaveLength(1);
	});

	it('links Profile visibility from the Name line', async () => {
		const { screen } = await setup();
		await expect
			.element(screen.getByRole('link', { name: 'Profile visibility' }))
			.toHaveAttribute('href', '/profile/privacy');
	});

	it('shows Man for mens', async () => {
		await setup({}, { ...SAVED, genderDivision: 'mens' });
		await expect
			.element(row('Gender'))
			.toHaveTextContent(
				"Gender Man Set once at sign-up. If it's wrong, delete your account and sign up again."
			);
	});

	it.each([
		['an empty', ''],
		['an unknown', 'mixed']
	])('shows Not set for %s gender', async (_, genderDivision) => {
		await setup({}, { ...SAVED, genderDivision });
		await expect
			.element(row('Gender'))
			.toHaveTextContent(
				"Gender Not set Set once at sign-up. If it's wrong, delete your account and sign up again."
			);
	});

	it.each([0, 1])(
		'opens the delete dialog from line button %i with the keyboard, and returns focus to it',
		async (index) => {
			const { screen } = await setup();
			const buttons = screen.getByRole('button', { name: 'delete your account' });
			await expect.element(buttons.first()).toBeVisible();
			expect(buttons.elements()).toHaveLength(2);
			const opener = buttons.nth(index);
			(opener.element() as HTMLElement).focus();
			await userEvent.keyboard('{Enter}');
			const dialog = page.getByRole('alertdialog', { name: 'Delete your account?' });
			await expect.element(dialog).toBeVisible();
			await userEvent.keyboard('{Escape}');
			await expect.element(dialog).not.toBeInTheDocument();
			await expect.element(opener).toHaveFocus();
		}
	);
});

describe('ProfileDetails: where you play', () => {
	it('starts with the stored place, and says who can see it', async () => {
		const { screen, city } = await setup();
		await expect.element(screen.getByRole('group', { name: 'Where you play' })).toBeVisible();
		await expect.element(city).toHaveValue('Zorvale, Quenmarch');
		await expect
			.element(screen.getByText('Other players see it only if you allow it in Profile visibility.'))
			.toBeVisible();
	});

	it('starts with the city alone when the region is empty, and empty with no city', async () => {
		const first = await setup({}, { ...SAVED, region: '' });
		await expect.element(first.city).toHaveValue('Zorvale');
		first.screen.unmount();
		const second = await setup({}, { ...SAVED, city: '', region: '' });
		await expect.element(second.city).toHaveValue('');
	});

	it('saves the stored place unchanged, as a picked place', async () => {
		const { updateMyPlace, save } = await setup();
		await save.click();
		await vi.waitFor(() =>
			expect(updateMyPlace).toHaveBeenCalledWith({ city: 'Zorvale', region: 'Quenmarch' })
		);
	});

	it('saves a picked city, shows the saved place and says Saved', async () => {
		const { screen, updateMyPlace, city, save } = await setup();
		await city.fill('Br');
		await screen.getByRole('option', { name: BRINDLEWICK.label }).click();
		await save.click();
		await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Saved'));
		expect(updateMyPlace).toHaveBeenCalledWith({ city: 'Brindlewick', region: 'Ostmere' });
		await expect.element(city).toHaveValue('Brindlewick, Ostmere');
	});

	it('sends an empty region as null', async () => {
		const noRegion: Place = { ...BRINDLEWICK, region: '', label: 'Brindlewick, Nowhere' };
		const { screen, updateMyPlace, city, save } = await setup({}, SAVED, [noRegion]);
		await city.fill('Br');
		await screen.getByRole('option', { name: noRegion.label }).click();
		await save.click();
		await vi.waitFor(() =>
			expect(updateMyPlace).toHaveBeenCalledWith({ city: 'Brindlewick', region: null })
		);
		await expect.element(city).toHaveValue('Brindlewick');
	});

	it('clears both with null when the field is cleared', async () => {
		const { updateMyPlace, city, save } = await setup();
		await city.fill('');
		await save.click();
		await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Saved'));
		expect(updateMyPlace).toHaveBeenCalledWith({ city: null, region: null });
		await expect.element(city).toHaveValue('');
	});

	it('refuses typed text without a picked city, and sends nothing', async () => {
		const { screen, updateMyPlace, city, save } = await setup();
		await city.fill('Somewhere');
		// The suggestions open over Save once the search answers. Wait for them, then close them.
		await expect.element(screen.getByRole('option', { name: BRINDLEWICK.label })).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.element(screen.getByRole('option')).not.toBeInTheDocument();
		await save.click();
		await expect.element(screen.getByText(NOT_LISTED)).toBeVisible();
		await expect.element(city).toHaveAttribute('aria-invalid', 'true');
		expect(updateMyPlace).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
	});

	it("shows the backend's city message under the field", async () => {
		const updateMyPlace = vi.fn(async () => {
			throw appError('validation', 422, 'Please check the highlighted fields.', {
				city: ['Ensure this value has at most 100 characters (it has 120).']
			});
		});
		const { city, save } = await setup({ updateMyPlace });
		await save.click();
		await expect
			.element(city)
			.toHaveAccessibleDescription('Ensure this value has at most 100 characters (it has 120).');
		expect(toast).not.toHaveBeenCalled();
	});

	it('says when to try again after too many changes', async () => {
		const updateMyPlace = vi.fn(async () => {
			throw appError('throttled', 429, 'Too many requests.', {}, 30);
		});
		const { screen, save } = await setup({ updateMyPlace });
		await save.click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent('Too many changes. Try again in 30 seconds.');
	});

	it('disables the button and shows a spinner while saving', async () => {
		let finish!: (value: MyProfile) => void;
		const updateMyPlace = vi.fn(
			() =>
				new Promise<MyProfile>((resolve) => {
					finish = resolve;
				})
		);
		const { screen, save } = await setup({ updateMyPlace });
		await save.click();
		await expect.element(save).toHaveAttribute('aria-disabled', 'true');
		await expect.element(save).toHaveTextContent('Saving…');
		expect(
			save.element().querySelector('svg.animate-spin, svg[class*="animate-spin"]')
		).not.toBeNull();
		await save.click({ force: true });
		expect(updateMyPlace).toHaveBeenCalledTimes(1);
		finish(SAVED);
		await expect
			.element(screen.getByRole('button', { name: 'Save' }))
			.not.toHaveAttribute('aria-disabled', 'true');
	});
});

describe('ProfileDetails: loading', () => {
	it('says it is loading until the details are there', async () => {
		const screen = await render(ProfileDetails, {
			deps: { fetchMyProfile: () => new Promise<MyProfile | null>(() => {}) }
		});
		await expect.element(screen.getByText('Loading your details…')).toBeInTheDocument();
	});

	it('says the details are not available on a 404 or 405', async () => {
		const screen = await render(ProfileDetails, { deps: { fetchMyProfile: async () => null } });
		await expect
			.element(screen.getByText("You can't see your details in the app yet."))
			.toBeVisible();
	});

	it('offers Try again when the read fails', async () => {
		const fetchMyProfile = vi
			.fn<ProfileDeps['fetchMyProfile']>()
			.mockRejectedValueOnce(appError('network', null, 'No answer.'))
			.mockResolvedValueOnce(SAVED);
		const screen = await render(ProfileDetails, { deps: { fetchMyProfile } });
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(screen.getByRole('heading', { name: 'Your details' })).toBeVisible();
		expect(fetchMyProfile).toHaveBeenCalledTimes(2);
	});

	it('asks nothing until the gate has the code', async () => {
		myCode.reset();
		const fetchMyProfile = vi.fn(async () => SAVED);
		const screen = await render(ProfileDetails, { deps: { fetchMyProfile } });
		await expect.element(screen.getByTestId('profile-details')).not.toBeInTheDocument();
		expect(fetchMyProfile).not.toHaveBeenCalled();
	});
});
