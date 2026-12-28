import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { MADE_UP_PICTURE, MISSING_PICTURE } from '#lib/mocks/test-pictures.js';
import ProfileHeader from './profile-header.svelte';
import ProfilePictureSection from './profile-picture-section.svelte';
import { ProfileStore } from './profile-store.svelte.js';
import type { MyProfile } from './types.js';

// An avatar that has shown a picture must show the initials again once the picture is gone or
// its new address fails to load. Made-up player and images.

vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;

function avatar(container: HTMLElement) {
	const root = container.querySelector('[data-slot="avatar"]') as HTMLElement;
	return {
		image: root.querySelector('img'),
		fallback: root.querySelector('[data-slot="avatar-fallback"]') as HTMLElement | null
	};
}

function initialsShown(container: HTMLElement): boolean {
	const { fallback } = avatar(container);
	return fallback !== null && getComputedStyle(fallback).display !== 'none';
}

describe('ProfileHeader after its picture changes', () => {
	it('shows the initials once the picture is removed', async () => {
		const screen = await render(ProfileHeader, {
			name: 'Oren Quill',
			titleId: 'player-title',
			picture: { small: MADE_UP_PICTURE, large: MADE_UP_PICTURE }
		});
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('loaded');
		await screen.rerender({ picture: null });
		await expect.poll(() => avatar(screen.container).image).toBeNull();
		await expect.poll(() => initialsShown(screen.container)).toBe(true);
	});

	it('shows the initials when the new picture fails to load', async () => {
		const screen = await render(ProfileHeader, {
			name: 'Oren Quill',
			titleId: 'player-title',
			picture: { small: MADE_UP_PICTURE, large: MADE_UP_PICTURE }
		});
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('loaded');
		await screen.rerender({ picture: { small: MISSING_PICTURE, large: MISSING_PICTURE } });
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('error');
		await expect.poll(() => initialsShown(screen.container)).toBe(true);
	});
});

describe('ProfilePictureSection after Remove', () => {
	it('shows the initials in place of the removed picture', async () => {
		const profile: MyProfile = {
			displayName: 'Fern Mock',
			nameLocked: false,
			birthMonth: 3,
			birthYear: 1990,
			genderDivision: 'womens',
			city: 'Zorvale',
			region: 'Quenmarch',
			estimatedRating: null,
			picture: { small: MADE_UP_PICTURE, large: MADE_UP_PICTURE },
			pictureUploadAllowed: true
		};
		const store = new ProfileStore({
			fetchMyProfile: async () => profile,
			removeMyPicture: async () => {},
			account: () => 'fern@example.com',
			ownCode: () => CODE,
			showPicture: vi.fn()
		});
		await store.load();
		const screen = await render(ProfilePictureSection, { store });
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('loaded');

		await screen.getByRole('button', { name: 'Remove picture' }).click();
		const ask = page.getByRole('alertdialog', { name: 'Remove your picture?' });
		await ask.getByRole('button', { name: 'Remove' }).click();
		await expect.element(screen.getByRole('button', { name: 'Add a picture' })).toBeVisible();
		expect(avatar(screen.container).image).toBeNull();
		await expect.poll(() => initialsShown(screen.container)).toBe(true);
		expect(avatar(screen.container).fallback?.textContent?.trim()).toBe('FM');
	});
});
