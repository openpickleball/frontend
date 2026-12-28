/**
 * Review defects:
 * 1. Two file choices in a row raced: the slower first file replaced the second in the crop, or
 *    reopened the crop after the second was saved. A removal confirmed during a decode, and a
 *    decode that ended after the upload right went away, still opened the crop, and the bitmap
 *    was never closed. Only the latest choice may open the crop, and a bitmap that will not show
 *    is closed.
 * 2. A browser that does not know `imageOrientation: 'from-image'` throws a TypeError, and every
 *    file showed the "can't open" message. The decode tries once more without options.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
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
const UNREADABLE = "We can't open this picture. Choose a JPEG, PNG or WebP photo.";
const WAIT = { timeout: 10_000 };

const realDecode = globalThis.createImageBitmap.bind(globalThis);

function canvas(width: number, height: number): HTMLCanvasElement {
	const el = document.createElement('canvas');
	el.width = width;
	el.height = height;
	const context = el.getContext('2d');
	if (!context) throw new Error('no 2d context');
	context.fillStyle = 'rgb(20, 140, 60)';
	context.fillRect(0, 0, width, height);
	return el;
}

async function madeUpPng(name: string): Promise<File> {
	const blob = await new Promise<Blob | null>((resolve) =>
		canvas(80, 60).toBlob(resolve, 'image/png')
	);
	if (!blob) throw new Error('no png');
	return new File([blob], name, { type: 'image/png' });
}

function choose(file: File) {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]');
	if (!input) throw new Error('no file input');
	const transfer = new DataTransfer();
	transfer.items.add(file);
	input.files = transfer.files;
	input.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Each decode waits until the test settles it, in any order. */
function heldDecodes() {
	const pending = new Map<string, (bitmap: ImageBitmap) => void>();
	vi.stubGlobal(
		'createImageBitmap',
		(file: File) =>
			new Promise<ImageBitmap>((resolve) => {
				pending.set(file.name, resolve);
			})
	);
	return {
		async settle(name: string): Promise<ImageBitmap> {
			await vi.waitFor(() => expect(pending.has(name)).toBe(true));
			const bitmap = await realDecode(canvas(80, 60));
			pending.get(name)?.(bitmap);
			return bitmap;
		}
	};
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

const dialog = () => page.getByRole('dialog', { name: 'Crop your picture' });

/** Every bitmap closed during the test, noted before the close runs. */
function watchCloses(): Set<ImageBitmap> {
	const closed = new Set<ImageBitmap>();
	const original = ImageBitmap.prototype.close;
	vi.spyOn(ImageBitmap.prototype, 'close').mockImplementation(function (this: ImageBitmap) {
		closed.add(this);
		original.call(this);
	});
	return closed;
}

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('ProfilePictureSection: file choices', { timeout: 30_000 }, () => {
	it('keeps the second choice when the first finishes decoding after it', async () => {
		const closed = watchCloses();
		const decodes = heldDecodes();
		await setup(NONE);
		choose(await madeUpPng('first.png'));
		choose(await madeUpPng('second.png'));
		const second = await decodes.settle('second.png');
		await expect.element(dialog(), WAIT).toBeVisible();
		const first = await decodes.settle('first.png');
		await vi.waitFor(() => expect(closed.has(first)).toBe(true));
		expect(closed.has(second)).toBe(false);
		await expect.element(dialog()).toBeVisible();
	});

	it('does not open the crop again after the second choice was saved', async () => {
		const closed = watchCloses();
		const decodes = heldDecodes();
		await setup(NONE);
		choose(await madeUpPng('first.png'));
		choose(await madeUpPng('second.png'));
		await decodes.settle('second.png');
		await dialog().getByRole('button', { name: 'Save' }).click();
		await expect.element(dialog(), WAIT).not.toBeInTheDocument();
		const first = await decodes.settle('first.png');
		await vi.waitFor(() => expect(closed.has(first)).toBe(true));
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('drops a decode that ends after the picture was removed', async () => {
		const closed = watchCloses();
		const decodes = heldDecodes();
		const { screen } = await setup(WITH);
		choose(await madeUpPng('first.png'));
		await screen.getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await ask.getByRole('button', { name: 'Remove' }).click();
		await expect.element(ask).not.toBeInTheDocument();
		const first = await decodes.settle('first.png');
		await vi.waitFor(() => expect(closed.has(first)).toBe(true));
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('drops a decode that ends after the upload right went away', async () => {
		const closed = watchCloses();
		const decodes = heldDecodes();
		const { store } = await setup(WITH);
		choose(await madeUpPng('first.png'));
		store.profile = { ...WITH, pictureUploadAllowed: false };
		const first = await decodes.settle('first.png');
		await vi.waitFor(() => expect(closed.has(first)).toBe(true));
		await expect.element(dialog()).not.toBeInTheDocument();
	});

	it('decodes without options when the browser does not know them', async () => {
		vi.stubGlobal('createImageBitmap', (file: File, options?: ImageBitmapOptions) => {
			if (options) return Promise.reject(new TypeError('Unknown imageOrientation'));
			return realDecode(file);
		});
		const { screen } = await setup(NONE);
		choose(await madeUpPng('photo.png'));
		await expect.element(dialog(), WAIT).toBeVisible();
		await expect.element(screen.getByText(UNREADABLE)).not.toBeInTheDocument();
	});
});
