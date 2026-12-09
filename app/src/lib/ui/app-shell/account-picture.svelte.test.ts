import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { MADE_UP_PICTURE, MISSING_PICTURE } from '#lib/mocks/test-pictures.js';
import AccountMenu from './account-menu.svelte';
import AccountTab from './account-tab.svelte';
import type { AccountInfo } from './nav.js';

// The account button (side nav) and the Account tab (phone) show the player's picture when the
// API sent one, and the initials otherwise or when it fails to load. Made-up player and images.

const account = (picture?: string): AccountInfo => ({
	name: 'Tamsin Vale',
	initials: 'TV',
	picture,
	signOut: vi.fn()
});

function avatar(container: HTMLElement) {
	const root = container.querySelector('[data-slot="avatar"]') as HTMLElement;
	return {
		root,
		image: root.querySelector('img'),
		fallback: root.querySelector('[data-slot="avatar-fallback"]') as HTMLElement
	};
}

describe.each([
	['AccountTab', AccountTab],
	['AccountMenu', AccountMenu]
] as const)('%s picture', (_name, Component) => {
	it('shows the picture with an empty alt, hidden from screen readers', async () => {
		const screen = await render(Component, { pathname: '/', account: account(MADE_UP_PICTURE) });
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('loaded');
		const { root, image, fallback } = avatar(screen.container);
		expect(image?.getAttribute('src')).toBe(MADE_UP_PICTURE);
		expect(image?.getAttribute('alt')).toBe('');
		expect(getComputedStyle(image as HTMLElement).display).not.toBe('none');
		expect(getComputedStyle(fallback).display).toBe('none');
		expect(root.getAttribute('aria-hidden')).toBe('true');
	});

	it('shows the initials when there is no picture', async () => {
		const screen = await render(Component, { pathname: '/', account: account() });
		const { image, fallback } = avatar(screen.container);
		expect(image).toBeNull();
		expect(fallback.textContent?.trim()).toBe('TV');
	});

	it('falls back to the initials when the picture fails to load', async () => {
		const screen = await render(Component, { pathname: '/', account: account(MISSING_PICTURE) });
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('error');
		const { image, fallback } = avatar(screen.container);
		expect(getComputedStyle(image as HTMLElement).display).toBe('none');
		expect(fallback.textContent?.trim()).toBe('TV');
		expect(getComputedStyle(fallback).display).not.toBe('none');
	});
});
