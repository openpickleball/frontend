import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import { AppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import ProfilePictureSection from './profile-picture-section.svelte';
import { ProfileStore, type ProfileDeps } from './profile-store.svelte.js';
import type { MyProfile, Picture } from './types.js';

// No Toaster is mounted here, so the toast call is what is checked.
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
// Made-up details. The picture URL is never fetched in these tests' assertions.
const PICTURE: Picture = {
	small: '/api/v1/players/P-4RWN-8TQ/picture/m1/128',
	large: '/api/v1/players/P-4RWN-8TQ/picture/m1/512'
};
const NONE: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	picture: null,
	pictureUploadAllowed: true
};
const WITH: MyProfile = { ...NONE, picture: PICTURE };
const DECODE_ERROR = "We can't open this picture. Choose a JPEG, PNG or WebP photo.";
const CROP_TITLE = 'Crop your picture';
// Chromium encodes canvas.toBlob in idle time, which can take about 5 seconds in a headless page.
const WAIT = { timeout: 10_000 };

/** A made-up PNG drawn on a canvas: a green square with a yellow band. No photos. */
async function madeUpPng(name = 'made-up.png'): Promise<File> {
	const canvas = document.createElement('canvas');
	canvas.width = 80;
	canvas.height = 60;
	const context = canvas.getContext('2d');
	if (!context) throw new Error('no 2d context');
	context.fillStyle = 'rgb(20, 140, 60)';
	context.fillRect(0, 0, 80, 60);
	context.fillStyle = 'rgb(240, 220, 40)';
	context.fillRect(0, 20, 80, 20);
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
	if (!blob) throw new Error('no png');
	return new File([blob], name, { type: 'image/png' });
}

function fileInput(): HTMLInputElement {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error('no file input');
	return input;
}

/** Choose a file as the picker would. */
function choose(file: File) {
	const input = fileInput();
	const transfer = new DataTransfer();
	transfer.items.add(file);
	input.files = transfer.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}

function appError(kind: AppError['kind'], status: number | null, message = 'x'): AppError {
	return new AppError({ kind, status, code: 'x', message, fields: {} });
}

async function setup(profile: MyProfile, deps: Partial<ProfileDeps> = {}) {
	const uploadMyPicture = vi.fn<(file: Blob) => Promise<MyProfile>>(async () => WITH);
	const removeMyPicture = vi.fn(async () => {});
	const showPicture = vi.fn();
	const store = new ProfileStore({
		fetchMyProfile: async () => profile,
		uploadMyPicture,
		removeMyPicture,
		account: () => 'fern@example.com',
		ownCode: () => CODE,
		showPicture,
		...deps
	});
	await store.load();
	const screen = await render(ProfilePictureSection, { store });
	return { screen, store, uploadMyPicture, removeMyPicture, showPicture };
}

beforeEach(() => vi.mocked(toast).mockClear());

describe('ProfilePictureSection: when it shows', () => {
	it('is not there with no picture when the player may not upload', async () => {
		const { screen } = await setup({ ...NONE, pictureUploadAllowed: false });
		await expect
			.element(screen.getByRole('heading', { name: 'Profile picture' }))
			.not.toBeInTheDocument();
		expect(document.querySelector('input[type="file"]')).toBeNull();
	});

	it('offers Add a picture with no picture, and initials', async () => {
		const { screen } = await setup(NONE);
		await expect.element(screen.getByRole('heading', { name: 'Profile picture' })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Add a picture' })).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Change picture' }))
			.not.toBeInTheDocument();
		await expect
			.element(screen.getByRole('button', { name: 'Remove picture' }))
			.not.toBeInTheDocument();
		await expect.element(screen.getByText('FM')).toBeInTheDocument();
	});

	it('offers Change picture and Remove picture with a picture', async () => {
		const { screen } = await setup(WITH);
		await expect.element(screen.getByRole('button', { name: 'Change picture' })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Remove picture' })).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Add a picture' }))
			.not.toBeInTheDocument();
	});

	it('shows the large picture with an empty alt', async () => {
		await setup(WITH);
		await vi.waitFor(() => {
			const image = document.querySelector('img');
			expect(image?.getAttribute('src')).toBe(PICTURE.large);
			expect(image?.getAttribute('alt')).toBe('');
		});
	});

	it('offers only Remove picture when the player has one but may not upload', async () => {
		const { screen } = await setup({ ...WITH, pictureUploadAllowed: false });
		await expect.element(screen.getByRole('button', { name: 'Remove picture' })).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Change picture' }))
			.not.toBeInTheDocument();
		expect(document.querySelector('input[type="file"]')).toBeNull();
	});

	it('takes JPEG, PNG and WebP files', async () => {
		await setup(NONE);
		expect(fileInput().accept).toBe('image/jpeg,image/png,image/webp');
	});

	it('opens the file picker from Add a picture', async () => {
		const { screen } = await setup(NONE);
		const click = vi.fn((event: Event) => event.preventDefault());
		fileInput().addEventListener('click', click);
		await screen.getByRole('button', { name: 'Add a picture' }).click();
		expect(click).toHaveBeenCalledTimes(1);
	});
});

describe('ProfilePictureSection: adding a picture', () => {
	it('crops the chosen file and saves one 1024 x 1024 JPEG', async () => {
		const { screen, uploadMyPicture, showPicture } = await setup(NONE);
		choose(await madeUpPng());
		const dialog = page.getByRole('dialog', { name: CROP_TITLE });
		await expect.element(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Save' }).click();
		await vi.waitFor(() => expect(uploadMyPicture).toHaveBeenCalledTimes(1), WAIT);
		const blob = uploadMyPicture.mock.calls[0]?.[0];
		if (!(blob instanceof Blob)) throw new Error('no blob');
		expect(blob.type).toBe('image/jpeg');
		const image = await createImageBitmap(blob);
		expect([image.width, image.height]).toEqual([1024, 1024]);
		await expect.element(dialog).not.toBeInTheDocument();
		expect(toast).toHaveBeenCalledWith('Picture saved');
		expect(showPicture).toHaveBeenCalledWith(CODE, PICTURE);
		await expect.element(screen.getByRole('button', { name: 'Change picture' })).toBeVisible();
	});

	it('clears the file input, so the same file opens the dialog again', async () => {
		const { uploadMyPicture } = await setup(NONE);
		const file = await madeUpPng();
		choose(file);
		const dialog = page.getByRole('dialog', { name: CROP_TITLE });
		await expect.element(dialog).toBeVisible();
		expect(fileInput().value).toBe('');
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog).not.toBeInTheDocument();
		choose(file);
		await expect.element(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		expect(uploadMyPicture).not.toHaveBeenCalled();
	});

	it('sends nothing when the crop is cancelled', async () => {
		const { uploadMyPicture } = await setup(NONE);
		choose(await madeUpPng());
		const dialog = page.getByRole('dialog', { name: CROP_TITLE });
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog).not.toBeInTheDocument();
		expect(uploadMyPicture).not.toHaveBeenCalled();
		expect(toast).not.toHaveBeenCalled();
	});

	it('says so, and sends nothing, for a file the browser cannot open', async () => {
		const { screen, uploadMyPicture } = await setup(NONE);
		choose(new File(['not a picture'], 'made-up.png', { type: 'image/png' }));
		await expect.element(screen.getByText(DECODE_ERROR)).toBeVisible();
		await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
		expect(uploadMyPicture).not.toHaveBeenCalled();
	});

	it('clears the decode message when a good file is chosen', async () => {
		const { screen } = await setup(NONE);
		choose(new File(['not a picture'], 'made-up.png', { type: 'image/png' }));
		await expect.element(screen.getByText(DECODE_ERROR)).toBeVisible();
		choose(await madeUpPng());
		await expect.element(page.getByRole('dialog', { name: CROP_TITLE })).toBeVisible();
		await expect.element(page.getByText(DECODE_ERROR)).not.toBeInTheDocument();
	});

	it("shows the store's error in the dialog and, after Cancel, in the section", async () => {
		const { screen } = await setup(NONE, {
			uploadMyPicture: vi.fn(async () => {
				throw appError('server', 503);
			})
		});
		choose(await madeUpPng());
		const dialog = page.getByRole('dialog', { name: CROP_TITLE });
		await dialog.getByRole('button', { name: 'Save' }).click();
		const message = "We couldn't save your picture. Try again later.";
		await expect.element(dialog.getByText(message), WAIT).toBeVisible();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(dialog).not.toBeInTheDocument();
		await expect.element(screen.getByText(message)).toBeVisible();
		expect(toast).not.toHaveBeenCalled();
	});
});

describe('ProfilePictureSection: removing the picture', () => {
	it('asks first, then removes it', async () => {
		const { screen, removeMyPicture, showPicture } = await setup(WITH);
		await screen.getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await expect.element(ask).toBeVisible();
		expect(removeMyPicture).not.toHaveBeenCalled();
		await ask.getByRole('button', { name: 'Remove' }).click();
		await vi.waitFor(() => expect(removeMyPicture).toHaveBeenCalledTimes(1));
		await expect.element(ask).not.toBeInTheDocument();
		expect(toast).toHaveBeenCalledWith('Picture removed');
		expect(showPicture).toHaveBeenCalledWith(CODE, null);
		await expect.element(screen.getByRole('button', { name: 'Add a picture' })).toBeVisible();
		await expect
			.element(screen.getByRole('button', { name: 'Remove picture' }))
			.not.toBeInTheDocument();
	});

	it('removes nothing when the player cancels', async () => {
		const { screen, removeMyPicture } = await setup(WITH);
		await screen.getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await ask.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(ask).not.toBeInTheDocument();
		expect(removeMyPicture).not.toHaveBeenCalled();
	});

	it('shows a failed removal in the section', async () => {
		const { screen } = await setup(WITH, {
			removeMyPicture: vi.fn(async () => {
				throw appError(
					'network',
					null,
					"We can't reach the server. Check your connection and try again."
				);
			})
		});
		await screen.getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await ask.getByRole('button', { name: 'Remove' }).click();
		await expect.element(ask).not.toBeInTheDocument();
		await expect
			.element(screen.getByText("We can't reach the server. Check your connection and try again."))
			.toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Remove picture' })).toBeVisible();
		expect(toast).not.toHaveBeenCalled();
	});
});
