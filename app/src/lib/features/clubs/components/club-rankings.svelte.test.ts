/**
 * The Rankings section of a club's page (frontend#993), and Back to it. SvelteKit's `snapshot` and
 * `navigating` are stand-ins: a test captures and restores as a navigation would. Made-up clubs and
 * players only.
 */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { snapshot } from '$app/navigation';
import { navigating } from '$app/state';
import { AGREEMENTS_REQUIRED, AGREEMENTS_REQUIRED_MESSAGE, type AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { FormatPick, forgetKeptLists, noteOwnChange } from '#lib/features/players/index.js';
import type { RankingPage, listClubRankings } from '#lib/features/rankings/index.js';
import type { ClubMembersPage, MyClub, clubMembers } from '../services.js';
import * as services from '../services.js';
import ClubPage from './club-page.svelte';
import { deferred, noMatches, offline, refusal, throttled } from './clubs-testing.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn(), snapshot: vi.fn() }));
vi.mock('#lib/features/auth/index.js', async (importOriginal) => {
	const real = await importOriginal<typeof import('#lib/features/auth/index.js')>();
	const watchSameAccount = () => ({
		...real.watchSameAccount(),
		stillSameAccount: async () => true
	});
	return { ...real, watchSameAccount };
});
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	joinClub: vi.fn()
}));
vi.mock('$app/state', () => {
	const navigating = $state<{ type: string | null }>({ type: null });
	return { navigating, page: { url: new URL('http://localhost/clubs/C-TEST-0001') } };
});

type Entry = { id: string; capture: () => unknown; restore: (value: unknown) => void };
/** What the page keeps of its lists in the history entry. */
const entry = (): Entry =>
	vi
		.mocked(snapshot)
		.mock.calls.map(([options]) => options as unknown as Entry)
		.findLast((options) => options.id === 'club-members')!;
const going = navigating as unknown as { type: string | null };

const CODE = 'C-TEST-0001';
const ME = 'P-TEST-0002';
type Format = Parameters<typeof listClubRankings>[1];
/** `count` made-up players, best first, with two who share a rank. */
const everyone = (format: Format, count = 30) =>
	Array.from({ length: count }, (_, i) => ({
		rank: i === 2 ? 2 : i + 1,
		code: `P-TEST-${String(i + 1).padStart(4, '0')}`,
		displayName: `${format === 'doubles' ? 'Bea' : 'Wren'} Made-Up ${i + 1}`,
		rating: Math.round((5 - Math.max(i === 2 ? 1 : i, 0) * 0.02) * 1000) / 1000,
		reliability: 80,
		reliabilityLevel: i === 0 ? ('building' as const) : ('reliable' as const),
		demonstration: true
	}));
const answer = (format: Format, offset: number, count = 30): RankingPage => ({
	entries: everyone(format, count).slice(offset, offset + 25),
	hasMore: count > offset + 25,
	areaTooSmall: false,
	demonstration: true
});
const NOBODY: RankingPage = {
	entries: [],
	hasMore: false,
	areaTooSmall: false,
	demonstration: true
};
const rankings = vi.fn<typeof listClubRankings>();
const members = vi.fn<typeof clubMembers>();
let pick: FormatPick;

beforeEach(() => {
	vi.clearAllMocks();
	rankings.mockReset().mockImplementation(async (_, format, offset) => answer(format, offset));
	members.mockReset().mockResolvedValue({ items: [], count: 0 });
	vi.mocked(services.joinClub).mockResolvedValue({} as MyClub);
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
		code: CODE,
		pick,
		members,
		rankings,
		matches: noMatches,
		deps: {
			fetchClub: async () => ({
				club: CODE,
				name: 'Osier Lane Club',
				city: '',
				region: '',
				picture: null,
				taken_down: false,
				member_count: 25,
				is_member: false
			}),
			settledClubs: async () => {},
			ownCode: async () => ME,
			fetchSettings: async () => null,
			myClubs: async () => []
		}
	});
const section = () => page.getByRole('region', { name: 'Rankings' });
const list = (format = 'Doubles') => section().getByRole('list', { name: `${format} rankings` });
const rows = () => section().getByRole('listitem');
const more = () => section().getByRole('button', { name: 'Show more' });
const alert = () => section().getByRole('alert');
const label = () => section().getByRole('button', { name: /^Pilot rating/ });
const choose = (name: string) =>
	(section().getByRole('radio', { name }).element() as HTMLElement).click();
const formats = () => rankings.mock.calls.map(([, format]) => format);

describe('the list', () => {
	it('comes right before Members, as sent, each row a link, with You on the own one', async () => {
		await open();
		await expect.element(list()).toBeVisible();
		const titles = page.getByRole('heading', { level: 2 }).elements();
		expect(titles.slice(0, 2).map((title) => title.textContent)).toEqual(['Rankings', 'Members']);
		const ranks = section().getByTestId('rank').elements();
		expect(ranks.slice(0, 4).map((rank) => rank.textContent?.trim())).toEqual(['1', '2', '2', '4']);
		await expect.element(rows().first()).toMatchTextContent(/Bea Made-Up 1.*5\.00.*Building/);
		await expect
			.element(rows().first().getByRole('link'))
			.toHaveAttribute('href', '/players/P-TEST-0001');
		await expect.element(rows().nth(1)).toMatchTextContent(/Bea Made-Up 2 ?, ?You/);
		expect(section().getByTestId('you-marker').elements()).toHaveLength(1);
	});

	it('has the label by its title only while a rating shows that is a pilot one', async () => {
		const first = deferred<RankingPage>();
		rankings.mockReturnValueOnce(first.promise);
		await open();
		await expect.element(section().getByText('Loading the rankings…')).toBeVisible();
		expect(label().elements()).toHaveLength(0);
		first.resolve(answer('doubles', 0));
		await expect.element(label()).toBeVisible();
		expect(label().elements()).toHaveLength(1);
		rankings.mockResolvedValueOnce(NOBODY);
		choose('Singles');
		await expect
			.element(section().getByText('No Singles rankings to show for this club.'))
			.toBeVisible();
		expect(label().elements()).toHaveLength(0);
	});

	it('has no label when the backend says that the ratings are no pilot ones', async () => {
		rankings.mockResolvedValue({ ...answer('doubles', 0), demonstration: false });
		await open();
		await expect.element(list()).toBeVisible();
		expect(label().elements()).toHaveLength(0);
	});

	it('says that there is nothing to show, with the picker still there', async () => {
		rankings.mockResolvedValue(NOBODY);
		await open();
		await expect
			.element(section().getByText('No Doubles rankings to show for this club.'))
			.toBeVisible();
		await expect.element(section().getByRole('radio', { name: 'Doubles' })).toBeChecked();
		expect(section().getByRole('list').elements()).toHaveLength(0);
	});
});

describe('the picker', () => {
	it('opens on the pick of the page, and reads the other format once', async () => {
		pick.pick('singles');
		await open();
		await expect.element(list('Singles')).toBeVisible();
		expect(formats()).toEqual(['singles']);
		choose('Doubles');
		await expect.element(list('Doubles')).toBeVisible();
		choose('Singles');
		await expect.element(list('Singles')).toBeVisible();
		expect(formats()).toEqual(['singles', 'doubles']);
	});

	it('follows the page when Back or a link brings another pick', async () => {
		await open();
		await expect.element(list('Doubles')).toBeVisible();
		pick.pick('singles');
		await expect.element(list('Singles')).toBeVisible();
	});
});

describe('Show more', () => {
	it('adds the rest, with focus on the first new row, and then no button', async () => {
		await open();
		await more().click();
		await expect.element(rows().nth(25).getByRole('link')).toHaveFocus();
		expect(rows().elements()).toHaveLength(30);
		expect(more().elements()).toHaveLength(0);
	});

	it('keeps the rows and the button when it failed, and says when to try again', async () => {
		await open();
		await expect.element(more()).toBeVisible();
		rankings.mockRejectedValueOnce(throttled());
		await more().click();
		await expect
			.element(alert())
			.toMatchTextContent("More players didn't load. Too many requests. Try again in a minute.");
		expect(rows().elements()).toHaveLength(25);
		await more().click();
		await expect.element(rows().nth(29)).toBeVisible();
		expect(alert().elements()).toHaveLength(0);
	});

	it('moves no focus into the other format when its answer lands after a pick', async () => {
		await open();
		await expect.element(more()).toBeVisible();
		rankings.mockImplementation(async (_, format, offset) => answer(format, offset, 60));
		choose('Singles');
		await more().click();
		await expect.element(rows().nth(49)).toBeVisible();
		choose('Doubles');
		const next = deferred<RankingPage>();
		rankings.mockReturnValueOnce(next.promise);
		await more().click();
		const singles = section().getByRole('radio', { name: 'Singles' }).element() as HTMLElement;
		singles.focus();
		singles.click();
		await expect.element(rows().nth(49)).toBeVisible();
		next.resolve(answer('doubles', 25));
		// The answer has landed, and what follows it has run.
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(document.activeElement).toBe(singles);
		choose('Doubles');
		await expect.element(rows().nth(29)).toBeVisible();
	});

	it('says how deep a ranking goes only once the list ends there', async () => {
		const depth = () => section().getByText('Rankings list at most the top 100 players.');
		rankings.mockImplementation(async (_, format, offset) => answer(format, offset, 100));
		await open();
		for (const last of [49, 74]) {
			await more().click();
			await expect.element(rows().nth(last)).toBeVisible();
			expect(depth().elements()).toHaveLength(0);
		}
		await more().click();
		await expect.element(depth()).toBeVisible();
	});
});

describe('on its own', () => {
	const HELD = refusal({
		kind: 'forbidden',
		status: 403,
		code: AGREEMENTS_REQUIRED,
		message: AGREEMENTS_REQUIRED_MESSAGE
	});
	it.each<[string, AppError, string]>([
		[
			'the connection',
			offline(),
			"We can't load the rankings right now. Check your connection and try again."
		],
		['the limit', throttled(), 'Too many requests. Try again in a minute.'],
		['the updated terms', HELD, AGREEMENTS_REQUIRED_MESSAGE]
	])('fails for %s without hiding the rest, and Try again reads it', async (_, error, text) => {
		rankings.mockRejectedValueOnce(error);
		await open();
		await expect.element(alert()).toMatchTextContent(text);
		await expect.element(page.getByRole('button', { name: 'Share' })).toBeVisible();
		await expect.element(page.getByText('No members to show.')).toBeVisible();
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(list()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('shows while the members fail', async () => {
		members.mockRejectedValue(offline());
		await open();
		await expect.element(list()).toBeVisible();
		await expect
			.element(page.getByRole('region', { name: 'Members' }).getByRole('alert'))
			.toBeVisible();
	});
});

/** Joins the club, with the next read of its rankings as `next`. */
async function join(next: Promise<RankingPage>) {
	await expect.element(list()).toBeVisible();
	rankings.mockReturnValueOnce(next);
	await page.getByRole('button', { name: /^Join/ }).click();
	const send = page.getByRole('alertdialog').getByRole('button', { name: 'Join' });
	await send.click();
	await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
}

describe('after a join', () => {
	it('reads the picked format again, with the rows there until it is here', async () => {
		await open();
		const next = deferred<RankingPage>();
		await join(next.promise);
		expect(formats()).toEqual(['doubles', 'doubles']);
		expect(rows().elements()).toHaveLength(25);
		await expect.element(list()).toHaveAttribute('aria-busy', 'true');
		await expect.element(more()).toHaveAttribute('aria-disabled', 'true');
		next.resolve({ ...answer('doubles', 0, 3) });
		await vi.waitFor(() => expect(rows().elements()).toHaveLength(3));
		await expect.element(list()).toHaveAttribute('aria-busy', 'false');
	});
});

describe('Back', () => {
	async function back(key: unknown) {
		await cleanup();
		rankings.mockClear();
		members.mockClear();
		going.type = 'popstate';
		await open();
		expect(rankings).not.toHaveBeenCalled();
		entry().restore(key);
		going.type = null;
	}

	it('shows both formats again with no read, and keeps only a key in the entry', async () => {
		await open();
		await more().click();
		await expect.element(rows().nth(29)).toBeVisible();
		choose('Singles');
		await expect.element(list('Singles')).toBeVisible();
		const key = entry().capture();
		expect(typeof key).toBe('string');
		await back(key);
		await expect.element(list('Singles')).toBeVisible();
		choose('Doubles');
		await expect.element(rows().nth(29)).toBeVisible();
		expect(rankings).not.toHaveBeenCalled();
		expect(members).not.toHaveBeenCalled();
	});

	it('keeps each list without the other one', async () => {
		members.mockRejectedValueOnce(offline());
		await open();
		await expect.element(list()).toBeVisible();
		await expect.element(page.getByRole('alert')).toBeVisible();
		await back(entry().capture());
		await expect.element(list()).toBeVisible();
		await expect.element(page.getByText('No members to show.')).toBeVisible();
		expect(rankings).not.toHaveBeenCalled();
		expect(members).toHaveBeenCalledOnce();

		await cleanup();
		rankings.mockRejectedValueOnce(offline());
		await open();
		await expect.element(alert()).toBeVisible();
		await expect.element(page.getByText('No members to show.')).toBeVisible();
		await back(entry().capture());
		await expect.element(list()).toBeVisible();
		expect(formats()).toEqual(['doubles']);
		expect(members).not.toHaveBeenCalled();
	});

	it('reads only the format that was not kept', async () => {
		await open();
		await expect.element(list()).toBeVisible();
		rankings.mockRejectedValueOnce(offline());
		choose('Singles');
		await expect.element(alert()).toBeVisible();
		await back(entry().capture());
		await expect.element(list('Singles')).toBeVisible();
		choose('Doubles');
		await expect.element(list('Doubles')).toBeVisible();
		expect(formats()).toEqual(['singles']);
	});

	it('reads again after a change of the own settings or clubs, and for another account', async () => {
		await open();
		await expect.element(list()).toBeVisible();
		noteOwnChange();
		expect(entry().capture()).toBeNull();
		await back(null);
		await expect.element(list()).toBeVisible();
		expect(rankings).toHaveBeenCalledOnce();
		const key = entry().capture();
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		await back(key);
		await expect.element(list()).toBeVisible();
		expect(rankings).toHaveBeenCalledOnce();
	});

	it('brings no row from before a join when the player leaves before the answer', async () => {
		// Singles was read before the join, and Doubles is still out when the player leaves.
		pick.pick('singles');
		await open();
		await expect.element(list('Singles')).toBeVisible();
		choose('Doubles');
		vi.mocked(services.joinClub).mockImplementationOnce(async () => {
			noteOwnChange();
			return {} as MyClub;
		});
		const late = deferred<ClubMembersPage>();
		await vi.waitFor(() => expect(members).toHaveBeenCalledOnce());
		members.mockReturnValueOnce(late.promise);
		await join(deferred<RankingPage>().promise);
		await vi.waitFor(() => expect(members).toHaveBeenCalledTimes(2));
		expect(rows().elements()).toHaveLength(25);
		const key = entry().capture();
		await back(key);
		await expect.element(list('Doubles')).toBeVisible();
		choose('Singles');
		await expect.element(list('Singles')).toBeVisible();
		expect(formats()).toEqual(['doubles', 'singles']);
	});
});
