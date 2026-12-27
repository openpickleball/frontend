/**
 * When another account signs in while the Community page is open, the rating spread shows that
 * account's place, never the one of the player before (frontend#792). The page stays mounted then.
 * Made-up players and ratings.
 */
import { flushSync } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import type { PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { FormatPick, myCode } from '#lib/features/players/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { PLAYERS, RATINGS } from '#lib/mocks/fixtures.js';
import CommunityPage from './community-page.svelte';

const codeOf = (key: 'tamsin' | 'oren') => PLAYERS.find((player) => player.key === key)!.code;
const TAMSIN = codeOf('tamsin');
const OREN = codeOf('oren');
const never = () => new Promise<never>(() => {});
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

const spread = () => page.getByRole('region', { name: 'How ratings are spread' });

afterEach(async () => {
	await cleanup();
	vi.unstubAllGlobals();
	myCode.reset();
	session.reset();
});

it('shows the place of the account that signed in, not of the player before', async () => {
	// The backend: who its session belongs to, and whether the ratings can be read.
	let signedIn = TAMSIN;
	let broken = true;
	const ratingsOf: string[] = [];
	vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
		const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
		if (pathname.endsWith('/insights/community')) return json(COMMUNITY_INSIGHTS);
		if (pathname.endsWith('/me/player')) {
			return json({ code: signedIn, display_name: 'Made Up', first_name: 'Made', picture: null });
		}
		const [, code] = /\/players\/([^/]+)\/ratings$/.exec(pathname) ?? [];
		if (!code) return json({ code: 'made_up', message: 'Made up.', errors: [] }, 404);
		ratingsOf.push(code);
		if (broken) return json({ code: 'made_up', message: 'Made up.', errors: [] }, 500);
		const ratings = code === OREN ? RATINGS.oren : RATINGS.tamsin;
		return json({ ratings, demonstration: true });
	});
	session.apply({ status: 'signed_in', email: 'tamsin@example.com' });
	myCode.code = TAMSIN as PlayerCode;
	myCode.status = 'ready';
	await render(CommunityPage, {
		pick: new FormatPick(),
		fetchGroups: never,
		fetchPredictions: never,
		fetchLive: never,
		fetchCharts: never
	});
	const again = spread().getByRole('button', { name: 'Try again' });
	await expect.element(again).toBeVisible();
	expect(ratingsOf).toEqual([TAMSIN]);

	// Another tab signed Oren in. The app finds out, and the code it knows is still Tamsin's.
	signedIn = OREN;
	broken = false;
	session.apply({ status: 'signed_in', email: 'oren@example.com' });
	flushSync();
	// The page may read by itself. If it still offers Try again, press it.
	(again.elements()[0] as HTMLElement | undefined)?.click();

	const place = spread().getByText('Your doubles rating is in the', { exact: false });
	await expect.element(place).toBeVisible();
	expect(place.element().textContent).toContain('in the 3.5 to 4.0 range');
	expect(ratingsOf.slice(1)).not.toContain(TAMSIN);
});
