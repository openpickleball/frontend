/**
 * "Your estimated rating" on Profile details, and its removal (frontend#982): only with one, never
 * a box to change it, and gone for good after a confirm. The session check and the removal are
 * stand-ins, and the data is made up.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile } from './types.js';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn(async () => {}), goto: vi.fn() }));

const EMAIL = 'fern@example.com';
const SAVED: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: '3.50',
	picture: null,
	pictureUploadAllowed: false
};

/** What the backend's session read answers. */
let signedInAs: string | null;
let sessionFails: boolean;
const removeMyEstimate = vi.fn<() => Promise<string | null>>();

const failed = (status: number | null) =>
	new AppError({
		kind: status === null ? 'network' : 'server',
		status,
		code: 'x',
		message: 'It failed.',
		fields: {}
	});

beforeEach(() => {
	signedInAs = EMAIL;
	sessionFails = false;
	removeMyEstimate.mockReset().mockResolvedValue(null);
	vi.mocked(toast).mockClear();
	vi.stubGlobal('fetch', async () => {
		if (sessionFails) return Response.json({}, { status: 500 });
		return signedInAs === null
			? Response.json(
					{ status: 401, data: { flows: [] }, meta: { is_authenticated: false } },
					{ status: 401 }
				)
			: Response.json({
					status: 200,
					data: { user: { email: signedInAs, has_usable_password: true }, methods: [] },
					meta: { is_authenticated: true }
				});
	});
	session.apply({ status: 'signed_in', email: EMAIL });
	myCode.reset();
	myCode.code = buildCode('player', '4RWN8TQ') as PlayerCode;
	myCode.status = 'ready';
	const h1 = document.createElement('h1');
	h1.tabIndex = -1;
	h1.textContent = 'Profile details';
	document.body.prepend(h1);
});

afterEach(() => {
	document.querySelector('body > h1')?.remove();
	vi.unstubAllGlobals();
	myCode.reset();
	session.reset();
});

const open = (estimatedRating: string | null = '3.50') =>
	render(ProfileDetails, {
		deps: { fetchMyProfile: async () => ({ ...SAVED, estimatedRating }), removeMyEstimate },
		emailDeps: { fetchPending: async () => null }
	});

const row = () => page.getByTestId('profile-estimate');
const remove = () => page.getByRole('button', { name: 'Remove your estimated rating' });
const dialog = () => page.getByRole('alertdialog', { name: 'Remove your estimated rating?' });
const confirm = () => dialog().getByRole('button', { name: 'Remove' });

describe('the row', () => {
	it('is the last of Your details, with the value, what it is and Remove, and no box', async () => {
		await open();
		await expect
			.element(row())
			.toMatchTextContent(
				/^Your estimated rating 3\.50 Your own guess from when you joined, not a rating\. Only you can see it\. Remove/
			);
		const items = page.getByRole('listitem').elements();
		expect(items.at(-1)).toBe(row().element());
		await expect.element(page.getByLabelText(/estimated rating\?/)).not.toBeInTheDocument();
		await expect.element(row().getByRole('textbox')).not.toBeInTheDocument();
	});

	it('is not there without an estimate', async () => {
		await open(null);
		await expect.element(page.getByText('Gender')).toBeVisible();
		await expect.element(row()).not.toBeInTheDocument();
		await expect.element(page.getByText(/estimated rating/i)).not.toBeInTheDocument();
	});
});

describe('Remove', () => {
	it('asks first, and says that it is for good', async () => {
		await open();
		await remove().click();
		await expect
			.element(dialog())
			.toHaveAccessibleDescription(
				"You can't give it again. Removing it doesn't change your rating."
			);
		expect(removeMyEstimate).not.toHaveBeenCalled();
	});

	it('changes nothing on Cancel or Escape, and gives focus back', async () => {
		await open();
		await remove().click();
		await dialog().getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(remove()).toHaveFocus();
		await userEvent.keyboard('{Enter}');
		await expect.element(dialog()).toBeVisible();
		await userEvent.keyboard('{Escape}');
		await expect.element(remove()).toHaveFocus();
		expect(removeMyEstimate).not.toHaveBeenCalled();
	});

	it('takes the row away, says so and moves focus to the page title', async () => {
		await open();
		await remove().click();
		await confirm().click();
		await expect.element(dialog()).not.toBeInTheDocument();
		await expect.element(row()).not.toBeInTheDocument();
		await expect.element(page.getByRole('heading', { level: 1 })).toHaveFocus();
		expect(toast).toHaveBeenCalledExactlyOnceWith('Estimated rating removed');
	});

	it.each([500, null])('shows a failure (%j) in the dialog, and can try again', async (status) => {
		removeMyEstimate.mockRejectedValueOnce(failed(status));
		await open();
		await remove().click();
		await confirm().click();
		await expect.element(dialog().getByRole('alert')).toHaveTextContent('It failed.');
		await expect.element(row()).toBeInTheDocument();
		expect(toast).not.toHaveBeenCalled();
		await confirm().click();
		await expect.element(row()).not.toBeInTheDocument();
		expect(removeMyEstimate).toHaveBeenCalledTimes(2);
	});

	it('gives focus back after a failure and Cancel, and forgets the failure', async () => {
		removeMyEstimate.mockRejectedValueOnce(failed(500));
		await open();
		await remove().click();
		await confirm().click();
		await expect.element(dialog().getByRole('alert')).toBeVisible();
		await dialog().getByRole('button', { name: 'Cancel' }).click();
		await expect.element(remove()).toHaveFocus();
		await remove().click();
		await expect.element(dialog()).toBeVisible();
		await expect.element(dialog().getByRole('alert')).not.toBeInTheDocument();
	});

	it('sends one removal for a double press, and holds the dialog meanwhile', async () => {
		let answer: (value: null) => void = () => {};
		removeMyEstimate.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		await open();
		await remove().click();
		const button = confirm().element() as HTMLElement;
		button.click();
		button.click();
		await expect.poll(() => removeMyEstimate.mock.calls.length).toBe(1);
		await expect.element(confirm()).toHaveAttribute('aria-busy', 'true');
		button.click();
		await userEvent.keyboard('{Escape}');
		await expect.element(dialog()).toBeVisible();
		answer(null);
		await expect.element(row()).not.toBeInTheDocument();
		expect(removeMyEstimate).toHaveBeenCalledTimes(1);
	});

	it.each(['other@example.com', null])(
		'sends nothing when the backend says %j is signed in',
		async (email) => {
			await open();
			await remove().click();
			signedInAs = email;
			await confirm().click();
			await expect.element(dialog()).not.toBeInTheDocument();
			expect(removeMyEstimate).not.toHaveBeenCalled();
			expect(toast).not.toHaveBeenCalled();
		}
	);

	it('sends nothing when the backend cannot say who is signed in, and says that it failed', async () => {
		await open();
		await remove().click();
		sessionFails = true;
		await confirm().click();
		await expect.element(dialog().getByRole('alert')).toBeVisible();
		expect(removeMyEstimate).not.toHaveBeenCalled();
		sessionFails = false;
		await confirm().click();
		await expect.element(row()).not.toBeInTheDocument();
	});
});
