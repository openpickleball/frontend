import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import ProfileHeader from './profile-header.svelte';
import { MADE_UP_PICTURE, MISSING_PICTURE } from '#lib/mocks/test-pictures.js';

// The header's avatar: the picture the API sent, or the initials. Made-up player and images.

function avatar(container: HTMLElement) {
	const root = container.querySelector('[data-slot="avatar"]') as HTMLElement;
	return {
		root,
		image: root.querySelector('img'),
		fallback: root.querySelector('[data-slot="avatar-fallback"]') as HTMLElement | null
	};
}

describe('ProfileHeader picture', () => {
	it('shows the small picture with an empty alt, hidden from screen readers', async () => {
		const screen = await render(ProfileHeader, {
			name: 'Oren Quill',
			titleId: 'player-title',
			picture: { small: MADE_UP_PICTURE, large: '/made-up/unused-512.png' }
		});
		const { root } = avatar(screen.container);
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('loaded');
		const { image, fallback } = avatar(screen.container);
		expect(image?.getAttribute('src')).toBe(MADE_UP_PICTURE);
		expect(image?.getAttribute('alt')).toBe('');
		expect(getComputedStyle(image as HTMLElement).display).not.toBe('none');
		expect(fallback === null || getComputedStyle(fallback).display === 'none').toBe(true);
		expect(root.getAttribute('aria-hidden')).toBe('true');
	});

	it('shows the initials when there is no picture', async () => {
		const screen = await render(ProfileHeader, { name: 'Oren Quill', titleId: 'player-title' });
		const { image, fallback } = avatar(screen.container);
		expect(image).toBeNull();
		expect(fallback?.textContent?.trim()).toBe('OQ');
	});

	it('falls back to the initials when the picture fails to load', async () => {
		const screen = await render(ProfileHeader, {
			name: 'Oren Quill',
			titleId: 'player-title',
			compact: true,
			picture: { small: MISSING_PICTURE, large: MISSING_PICTURE }
		});
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('error');
		const { image, fallback } = avatar(screen.container);
		expect(getComputedStyle(image as HTMLElement).display).toBe('none');
		expect(fallback?.textContent?.trim()).toBe('OQ');
		expect(getComputedStyle(fallback as HTMLElement).display).not.toBe('none');
	});
});
