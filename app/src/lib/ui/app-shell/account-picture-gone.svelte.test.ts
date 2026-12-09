import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { MADE_UP_PICTURE, MISSING_PICTURE } from '#lib/mocks/test-pictures.js';
import AccountMenu from './account-menu.svelte';
import AccountTab from './account-tab.svelte';
import type { AccountInfo } from './nav.js';

// The account button and the Account tab stay mounted while the player changes or removes their
// picture, so they must show the initials again once it is gone or fails to load. Made-up player
// and images.

const account = (picture?: string): AccountInfo => ({
	name: 'Tamsin Vale',
	initials: 'TV',
	picture,
	signOut: vi.fn()
});

function avatar(container: HTMLElement) {
	const root = container.querySelector('[data-slot="avatar"]') as HTMLElement;
	return {
		image: root.querySelector('img'),
		fallback: root.querySelector('[data-slot="avatar-fallback"]') as HTMLElement
	};
}

function initialsShown(container: HTMLElement): boolean {
	return getComputedStyle(avatar(container).fallback).display !== 'none';
}

describe.each([
	['AccountTab', AccountTab],
	['AccountMenu', AccountMenu]
] as const)('%s after the picture changes', (_name, Component) => {
	it('shows the initials once the picture is removed', async () => {
		const screen = await render(Component, { pathname: '/', account: account(MADE_UP_PICTURE) });
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('loaded');
		await screen.rerender({ account: account() });
		await expect.poll(() => avatar(screen.container).image).toBeNull();
		await expect.poll(() => initialsShown(screen.container)).toBe(true);
	});

	it('shows the initials when the new picture fails to load', async () => {
		const screen = await render(Component, { pathname: '/', account: account(MADE_UP_PICTURE) });
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('loaded');
		await screen.rerender({ account: account(MISSING_PICTURE) });
		await expect.poll(() => avatar(screen.container).image?.dataset.status).toBe('error');
		await expect.poll(() => initialsShown(screen.container)).toBe(true);
	});
});
