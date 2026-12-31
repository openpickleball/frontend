/**
 * A navigation never reads a club's rankings again by itself (frontend#993). After a failure only a
 * press does, because the reads share a limit with the members. SvelteKit's `navigating` is a stand-in.
 * Made-up clubs and players only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { tick } from 'svelte';
import { navigating } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import { FormatPick, forgetKeptLists } from '#lib/features/players/index.js';
import type { listClubRankings } from '#lib/features/rankings/index.js';
import ClubPage from './club-page.svelte';
import { deferred, noMatches, noRankings, offline, refusal, throttled } from './clubs-testing.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn(), snapshot: vi.fn() }));
vi.mock('$app/state', () => {
	const navigating = $state<{ type: string | null }>({ type: null });
	return { navigating, page: { url: new URL('http://localhost/clubs/C-TEST-0001') } };
});

const going = navigating as unknown as { type: string | null };
const rankings = vi.fn<typeof listClubRankings>();
let pick: FormatPick;

beforeEach(() => {
	rankings.mockReset().mockImplementation(noRankings);
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.clubs = [];
	pick = new FormatPick();
	going.type = null;
});
afterEach(async () => {
	await cleanup();
	forgetKeptLists();
	session.reset();
});

const open = () =>
	render(ClubPage, {
		code: 'C-TEST-0001',
		pick,
		rankings,
		matches: noMatches,
		members: async () => ({ items: [], count: 0 }),
		deps: {
			fetchClub: async () => ({
				club: 'C-TEST-0001',
				name: 'Osier Lane Club',
				city: '',
				region: '',
				picture: null,
				taken_down: false,
				member_count: 25,
				is_member: false
			}),
			settledClubs: async () => {},
			ownCode: async () => 'P-TEST-0002',
			fetchSettings: async () => null,
			myClubs: async () => []
		}
	});
const section = () => page.getByRole('region', { name: 'Rankings' });
const alert = () => section().getByRole('alert');
const empty = (format: string) =>
	section().getByText(`No ${format} rankings to show for this club.`);
/** `navigating.type`, with the page's effects run after it. */
async function go(type: string | null) {
	going.type = type;
	await tick();
}

const failures = [
	['a 429', () => throttled()],
	['a 500', () => refusal()],
	['no connection', () => offline()]
] as const;

describe.each(['link', 'popstate'])('a navigation of type %s', (type) => {
	it.each(failures)('does not read again after %s', async (_, failure) => {
		rankings.mockRejectedValueOnce(failure());
		await open();
		await expect.element(alert()).toBeVisible();
		await go(type);
		expect(rankings).toHaveBeenCalledOnce();
		await go(null);
		expect(rankings).toHaveBeenCalledOnce();
		await expect.element(alert()).toBeVisible();
	});
});

it('reads once when the read fails before the navigation that opened the page has ended', async () => {
	const answer = deferred<never>();
	rankings.mockReturnValueOnce(answer.promise);
	await go('link');
	await open();
	await vi.waitFor(() => expect(rankings).toHaveBeenCalledOnce());
	answer.reject(throttled());
	await expect.element(alert()).toBeVisible();
	await go(null);
	expect(rankings).toHaveBeenCalledOnce();
});

it("reads a picked format once when it fails before the pick's own navigation has ended", async () => {
	await open();
	await expect.element(empty('Doubles')).toBeVisible();
	rankings.mockRejectedValueOnce(throttled());
	await go('goto');
	pick.pick('singles');
	await expect.element(alert()).toBeVisible();
	await go(null);
	expect(rankings.mock.calls.map(([, format]) => format)).toEqual(['doubles', 'singles']);
});

it('reads once, at the end of a Back that opens the page', async () => {
	await go('popstate');
	await open();
	expect(rankings).not.toHaveBeenCalled();
	await go(null);
	await expect.element(empty('Doubles')).toBeVisible();
	expect(rankings).toHaveBeenCalledOnce();
});

it('still reads a format that failed when the player picks it again', async () => {
	rankings.mockRejectedValueOnce(throttled());
	await open();
	await expect.element(alert()).toBeVisible();
	pick.pick('singles');
	await expect.element(empty('Singles')).toBeVisible();
	pick.pick('doubles');
	await expect.element(empty('Doubles')).toBeVisible();
	expect(rankings).toHaveBeenCalledTimes(3);
});
