/**
 * The Community page does not read the player's code during a sign out or an account deletion, and
 * its trail does not change then (frontend#794, frontend#652). The root layout forgets the code at
 * once, while the page is still open. A made-up player.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import CommunityPage from './community-page.svelte';

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const never = () => new Promise<never>(() => {});
const readCode = vi.fn(never);

const trail = () => page.getByRole('navigation', { name: 'Breadcrumb' });
/** Where each link of the trail goes. */
const links = () =>
	[...trail().element().querySelectorAll('a')].map((link) => link.getAttribute('href'));

beforeEach(() => {
	readCode.mockClear();
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
});

afterEach(async () => {
	await cleanup();
	myCode.reset();
	session.reset();
});

it.each([
	['a sign out', () => session.beginSignOut()],
	['an account deletion', () => (session.deleting = true)]
])('keeps the trail and reads nothing when %s forgets the code', async (_, begin) => {
	myCode.code = CODE;
	myCode.status = 'ready';
	await render(CommunityPage, {
		format: null,
		fetchPredictions: never,
		fetchCharts: never,
		readCode
	});
	await expect.element(trail()).toBeVisible();
	expect(links()).toEqual(['/', `/players/${CODE}/insights`]);

	begin();
	myCode.reset();
	flushSync();
	expect(readCode).not.toHaveBeenCalled();
	expect(links()).toEqual(['/', `/players/${CODE}/insights`]);
});

it('reads nothing when it opens during a sign out', async () => {
	session.beginSignOut();
	await render(CommunityPage, {
		format: null,
		fetchPredictions: never,
		fetchCharts: never,
		readCode
	});
	await expect.element(trail()).toBeVisible();
	flushSync();
	expect(readCode).not.toHaveBeenCalled();
});
