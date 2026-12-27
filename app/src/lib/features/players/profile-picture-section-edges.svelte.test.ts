/**
 * Review defects 2, 3 and 5:
 * 2. After a removal by a player who may not upload, the section hid and focus fell to the body.
 * 3. A 403 whose re-read left no picture and no upload rights kept the crop dialog open, with
 *    Save live and the bitmap held.
 * 5. A file decoded after the section was gone kept its bitmap open.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import ProfilePictureSection from './profile-picture-section.svelte';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
// Made-up details. The URLs are not API routes, so nothing goes to the dev proxy.
const NONE: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: null,
	pictureUploadAllowed: true
};
const WITH: MyProfile = {
	...NONE,
	picture: { small: '/made-up/picture-128.png', large: '/made-up/picture-512.png' }
};
const FORBIDDEN = "You can't add a picture right now.";
const WAIT = { timeout: 10_000 };

async function madeUpPng(): Promise<File> {
	const canvas = document.createElement('canvas');
	canvas.width = 80;
	canvas.height = 60;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('no 2d context');
	context.fillStyle = 'rgb(20, 140, 60)';
	context.fillRect(0, 0, 80, 60);
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!blob) throw new Error('no png');
	return new File([blob], 'made-up.png', { type: 'image/png' });
}

function choose(file: File) {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error('no file input');
	const transfer = new DataTransfer();
	transfer.items.add(file);
	input.files = transfer.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function setup(profile: MyProfile, deps: Partial<ProfileDeps> = {}) {
	const store = new ProfileStore({
		fetchMyProfile: async () => profile,
		uploadMyPicture: async () => WITH,
		removeMyPicture: async () => {},
		account: () => 'fern@example.com',
		ownCode: () => CODE,
		showPicture: () => {},
		...deps
	});
	await store.load();
	const screen = await render(ProfilePictureSection, { store });
	return { screen, store };
}

let title: HTMLElement | null = null;
afterEach(() => {
	title?.remove();
	title = null;
	vi.restoreAllMocks();
});

describe('ProfilePictureSection edges', { timeout: 30_000 }, () => {
	it('moves focus to the page title after a removal leaves no section', async () => {
		title = document.createElement('h1');
		title.tabIndex = -1;
		title.textContent = 'Profile details';
		document.body.prepend(title);
		const { screen } = await setup({ ...WITH, pictureUploadAllowed: false });
		await screen.getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await ask.getByRole('button', { name: 'Remove' }).click();
		await expect.element(ask).not.toBeInTheDocument();
		await vi.waitFor(() => expect(document.activeElement).toBe(title));
	});

	it('closes the crop and keeps the message when a 403 takes away upload rights', async () => {
		const close = vi.spyOn(ImageBitmap.prototype, 'close');
		let reads = 0;
		const { screen } = await setup(NONE, {
			fetchMyProfile: async () => (reads++ === 0 ? NONE : { ...NONE, pictureUploadAllowed: false }),
			uploadMyPicture: async () => {
				throw new AppError({
					kind: 'forbidden',
					status: 403,
					code: 'x',
					message: 'x',
					fields: {}
				});
			}
		});
		choose(await madeUpPng());
		const dialog = page.getByRole('dialog', { name: 'Crop your picture' });
		await dialog.getByRole('button', { name: 'Save' }).click();
		await expect.element(dialog, WAIT).not.toBeInTheDocument();
		await expect.element(screen.getByText(FORBIDDEN)).toBeVisible();
		expect(close).toHaveBeenCalled();
	});

	it('closes a bitmap decoded after the section is gone', async () => {
		const close = vi.spyOn(ImageBitmap.prototype, 'close');
		const { screen } = await setup(NONE);
		const file = await madeUpPng();
		choose(file);
		screen.unmount();
		await vi.waitFor(() => expect(close).toHaveBeenCalled());
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
	});
});
