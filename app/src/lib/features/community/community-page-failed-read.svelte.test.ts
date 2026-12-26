/**
 * When the Community page can't read the player's code, the trail still leads to Insights: only an
 * account with no player has none (frontend#794). `/ratings/history` opens the player's own
 * Insights. A made-up player.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { FormatPick, myCode } from '#lib/features/players/index.js';
import CommunityPage from './community-page.svelte';

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const never = () => new Promise<never>(() => {});

const trail = () => page.getByRole('navigation', { name: 'Breadcrumb' });
/** The trail's steps, each with where it goes, once no step is a placeholder. */
const steps = () =>
	trail().element().querySelector('[data-slot="skeleton"]')
		? 'loading'
		: [...trail().element().querySelectorAll('li')].map((step) => [
				step.textContent?.trim(),
				step.querySelector('a')?.getAttribute('href') ?? null
			]);

const refusal = (status: number) => async () =>
	new Response('{"code":"made_up","message":"Made up.","errors":[]}', {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

beforeEach(() => session.apply({ status: 'signed_in', email: 'quill@example.com' }));

afterEach(async () => {
	await cleanup();
	vi.unstubAllGlobals();
	myCode.reset();
	session.reset();
});

it.each([
	[
		'offline',
		async () => {
			throw new TypeError('Failed to fetch');
		}
	],
	['too many requests', refusal(429)],
	['a failure on our side', refusal(500)]
])('keeps the way to Insights, with the format pick, after %s', async (_, answer) => {
	const fetch = vi.fn(answer);
	vi.stubGlobal('fetch', fetch);
	await render(CommunityPage, {
		pick: new FormatPick({ format: 'singles' }),
		fetchSpreads: never,
		fetchGroups: never,
		fetchPredictions: never,
		fetchLive: never,
		fetchCharts: never
	});
	await expect.element(trail()).toBeVisible();
	await expect.poll(steps).toEqual([
		['Home', '/'],
		['Insights', '/ratings/history?format=singles'],
		['Community', null]
	]);
	expect(fetch).toHaveBeenCalled();

	// The code turns up later, such as when the root layout reads it: the link is direct then.
	myCode.code = CODE;
	await expect.poll(steps).toEqual([
		['Home', '/'],
		['Insights', `/players/${CODE}/insights?format=singles`],
		['Community', null]
	]);
});
