/**
 * The Community page reads nothing about the player, not the code nor the ratings, during a sign out or an account deletion, and
 * its trail does not change then (frontend#794, frontend#652). The root layout forgets the code at
 * once, while the page is still open. A made-up player.
 */
import { flushSync } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { FormatPick, myCode } from '#lib/features/players/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import CommunityPage from './community-page.svelte';
import { toRatingSpreads } from './rating-spread.js';

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const never = () => new Promise<never>(() => {});
const readCode = vi.fn(never);
const fetchOwnRatings = vi.fn(never);

const trail = () => page.getByRole('navigation', { name: 'Breadcrumb' });
/** Where each link of the trail goes. */
const links = () =>
	[...trail().element().querySelectorAll('a')].map((link) => link.getAttribute('href'));

beforeEach(() => {
	readCode.mockClear();
	fetchOwnRatings.mockClear();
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
		pick: new FormatPick(),
		fetchSpreads: never,
		fetchOwnRatings,
		fetchPredictions: never,
		fetchCharts: never,
		readCode
	});
	await expect.element(trail()).toBeVisible();
	expect(links()).toEqual(['/', `/players/${CODE}/insights`]);
	await expect.poll(() => fetchOwnRatings.mock.calls).toEqual([[CODE]]);

	begin();
	myCode.reset();
	flushSync();
	expect(readCode).not.toHaveBeenCalled();
	expect(fetchOwnRatings).toHaveBeenCalledTimes(1);
	expect(links()).toEqual(['/', `/players/${CODE}/insights`]);
});

it.each([
	['a sign out', null, () => session.beginSignOut()],
	['a sign out, with the code known', CODE, () => session.beginSignOut()],
	['an account deletion', null, () => (session.deleting = true)],
	['an account deletion, with the code known', CODE, () => (session.deleting = true)]
])('reads nothing about the player when it opens during %s', async (_, code, begin) => {
	begin();
	myCode.code = code;
	await render(CommunityPage, {
		pick: new FormatPick(),
		fetchSpreads: async () => toRatingSpreads(COMMUNITY_INSIGHTS),
		fetchOwnRatings,
		fetchPredictions: never,
		fetchCharts: never,
		readCode
	});
	// Both reads of the section are over.
	await expect.element(page.getByTestId('rating-spread')).toBeVisible();
	expect(readCode).not.toHaveBeenCalled();
	expect(fetchOwnRatings).not.toHaveBeenCalled();
});
