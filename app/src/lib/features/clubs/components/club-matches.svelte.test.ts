/**
 * The Matches section of a club's page (frontend#993), and Back to it. SvelteKit's `snapshot` and
 * `navigating` are stand-ins: a test captures and restores as a navigation would. Made-up clubs and
 * players only.
 */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { snapshot } from '$app/navigation';
import { navigating } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import type { Api } from '#lib/api/index.js';
import { forgetKeptLists, noteOwnChange } from '#lib/features/players/index.js';
import { updateMySettings } from '#lib/features/players/services.js'; // eslint-disable-line boundaries/dependencies -- the real save counts itself, which is what these tests need
import { joinClub, leaveClub, setHomeClub } from '../services.js';
import type { ClubMatchesPage, clubMatches, clubMembers } from '../services.js';
import ClubPage from './club-page.svelte';
import { clubMatch, deferred, noRankings, offline, throttled } from './clubs-testing.js';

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
	joinClub: vi.fn(),
	leaveClub: vi.fn(),
	setHomeClub: vi.fn()
}));
vi.mock('$app/state', () => {
	const navigating = $state<{ type: string | null }>({ type: null });
	return { navigating, page: { url: new URL('http://localhost/clubs/C-TEST-0001') } };
});

type Entry = { id: string; capture: () => unknown; restore: (value: unknown) => void };
/** What the page keeps in the history entry. */
const entry = (): Entry =>
	vi
		.mocked(snapshot)
		.mock.calls.map(([options]) => options as unknown as Entry)
		.findLast((options) => options.id === 'club-members')!;
const going = navigating as unknown as { type: string | null };

const CODE = 'C-TEST-0001';
const PLAYED = Array.from({ length: 7 }, (_, i) => clubMatch(i + 1));
const answer = async (_: string, offset: number): Promise<ClubMatchesPage> => ({
	items: PLAYED.slice(offset, offset + 5),
	count: PLAYED.length
});
const matches = vi.fn<typeof clubMatches>();
const members = vi.fn<typeof clubMembers>();
let isMember = false;

beforeEach(() => {
	vi.clearAllMocks();
	matches.mockReset().mockImplementation(answer);
	members.mockReset().mockResolvedValue({ items: [], count: 0 });
	isMember = false;
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.clubs = [];
	going.type = null;
});
afterEach(async () => {
	await cleanup();
	forgetKeptLists();
	session.reset();
});

const MINE = {
	club: CODE,
	name: 'Osier Lane Club',
	city: '',
	region: '',
	picture: null,
	home_club: false
};
const open = () =>
	render(ClubPage, {
		code: CODE,
		matches,
		members,
		rankings: noRankings,
		deps: {
			fetchClub: async () => ({
				club: CODE,
				name: 'Osier Lane Club',
				city: '',
				region: '',
				picture: null,
				taken_down: false,
				member_count: 3,
				is_member: isMember
			}),
			settledClubs: async () => {},
			ownCode: async () => 'P-TEST-0001',
			fetchSettings: async () => null,
			myClubs: async () => (isMember ? [MINE] : [])
		}
	});
const RULE = 'Only confirmed matches where every player shows their clubs are listed here.';
const section = () => page.getByRole('region', { name: 'Matches', exact: true });
const rows = () => section().getByTestId('feed-row');
const more = () => section().getByRole('button', { name: 'Show more' });
const alert = () => section().getByRole('alert');

it('comes after the members, with each match in the order sent and no link', async () => {
	matches.mockResolvedValue({
		items: [clubMatch(3, { eventName: 'Osier Spring Open' }), clubMatch(1)],
		count: 2
	});
	await open();
	await expect.element(rows().nth(1)).toBeVisible();
	const list = section().getByRole('list', { name: 'Matches at this club' });
	expect(list.getByRole('listitem').elements()).toHaveLength(2);
	await expect.element(rows().first()).toMatchTextContent('Singles · Fri 27 Nov');
	await expect.element(rows().first()).toMatchTextContent('Osier Spring Open');
	await expect.element(rows().nth(1)).toMatchTextContent('Ada Fenwick 1');
	expect(section().getByRole('link').elements()).toHaveLength(0);
	const titles = page.getByRole('heading', { level: 2 }).elements();
	expect(titles.map((title) => title.textContent)).toEqual([
		'Rankings',
		'Members',
		'Matches',
		'Something wrong with this club?'
	]);
});

it('says which matches are listed in every state', async () => {
	const first = deferred<ClubMatchesPage>();
	matches.mockReturnValueOnce(first.promise);
	await open();
	await expect.element(section().getByText('Loading the matches…')).toBeVisible();
	await expect.element(section().getByText(RULE, { exact: true })).toBeVisible();
	first.reject(offline());
	await expect
		.element(alert())
		.toMatchTextContent("We can't load the matches right now. Check your connection");
	await expect.element(section().getByText(RULE, { exact: true })).toBeVisible();
	await expect.element(page.getByRole('button', { name: 'Share' })).toBeVisible();
	matches.mockResolvedValueOnce({ items: [], count: 0 });
	await section().getByRole('button', { name: 'Try again' }).click();
	await expect.element(section().getByText('No matches to show for this club.')).toBeVisible();
	await expect.element(section().getByText(RULE, { exact: true })).toBeVisible();
	await expect.element(section()).toHaveFocus();
});

it('says when to try again after too many, and sends nothing by itself or before that', async () => {
	matches.mockRejectedValueOnce(throttled());
	await open();
	await expect.element(alert()).toMatchTextContent('Too many requests. Try again in a minute.');
	await section().getByRole('button', { name: 'Try again' }).click();
	await expect.element(alert()).toBeVisible();
	expect(matches).toHaveBeenCalledOnce();
});

describe('Show more', () => {
	it('adds the next page, with focus on the first new row, and then no button', async () => {
		await open();
		await more().click();
		await expect.element(rows().nth(5)).toHaveFocus();
		expect(rows().elements()).toHaveLength(7);
		expect(more().elements()).toHaveLength(0);
	});

	it('keeps the rows and the button when it failed', async () => {
		await open();
		await expect.element(more()).toBeVisible();
		matches.mockRejectedValueOnce(offline());
		await more().click();
		await expect.element(alert()).toMatchTextContent("More matches didn't load.");
		expect(rows().elements()).toHaveLength(5);
		await more().click();
		await expect.element(rows().nth(6)).toBeVisible();
		expect(alert().elements()).toHaveLength(0);
	});

	it('keeps focus in the section when the list ended between two reads', async () => {
		await open();
		await expect.element(more()).toBeVisible();
		matches.mockResolvedValueOnce({ items: [], count: 5 });
		await more().click();
		await expect.element(section()).toHaveFocus();
		expect(rows().elements()).toHaveLength(5);
	});
});

async function press(name: RegExp, confirm?: string) {
	await page.getByRole('button', { name }).click();
	if (confirm) {
		await page.getByRole('alertdialog').getByRole('button', { name: confirm }).click();
	}
}

describe('a change of the own clubs', () => {
	it.each([
		['a join', false, joinClub, /^Join/, 'Join'],
		['a leave', true, leaveClub, /^Leave/, 'Leave'],
		['a new home club', true, setHomeClub, /home club/, undefined]
	] as const)('leaves the matches as they are after %s', async (_, member, call, name, confirm) => {
		isMember = member;
		await open();
		await more().click();
		await expect.element(rows().nth(6)).toBeVisible();
		vi.mocked<(...args: never[]) => Promise<unknown>>(call).mockImplementation(async () => {
			if (call !== (setHomeClub as unknown)) isMember = !member;
			return MINE;
		});
		await press(name, confirm);
		await vi.waitFor(() => expect(members).toHaveBeenCalledTimes(2));
		expect(call).toHaveBeenCalledOnce();
		expect(matches).toHaveBeenCalledTimes(2);
		expect(rows().elements()).toHaveLength(7);
	});
});

describe('Back', () => {
	/** Shows every match and leaves. Gives what the entry keeps. */
	async function leave() {
		await open();
		await more().click();
		await expect.element(rows().nth(6)).toBeVisible();
		const key = entry().capture();
		await cleanup();
		matches.mockClear();
		members.mockClear();
		return key;
	}
	async function back(key: unknown) {
		going.type = 'popstate';
		await open();
		expect(matches).not.toHaveBeenCalled();
		entry().restore(key);
		going.type = null;
	}

	it('shows every row again with no read, and keeps only a key in the entry', async () => {
		const key = await leave();
		expect(JSON.stringify(key)).not.toMatch(/fenwick|match/i);
		await back(key);
		await expect.element(rows().nth(6)).toBeVisible();
		expect(matches).not.toHaveBeenCalled();
	});

	it('reads only the list that could not be kept', async () => {
		members.mockRejectedValueOnce(offline());
		const key = await leave();
		await back(key);
		await expect.element(rows().nth(6)).toBeVisible();
		expect(matches).not.toHaveBeenCalled();
		expect(members).toHaveBeenCalledOnce();
	});

	it('reads the matches when only they could not be kept', async () => {
		matches.mockRejectedValueOnce(offline());
		await open();
		await expect.element(alert()).toBeVisible();
		await expect.element(page.getByText('No members to show.')).toBeVisible();
		const key = entry().capture();
		expect(key).not.toBeNull();
		await cleanup();
		matches.mockClear();
		members.mockClear();
		await back(key);
		await expect.element(rows().nth(4)).toBeVisible();
		expect(matches).toHaveBeenCalledOnce();
		expect(members).not.toHaveBeenCalled();
	});

	it('reads the first page after a change of the own settings', async () => {
		const key = await leave();
		noteOwnChange();
		await back(key);
		await expect.element(rows().nth(4)).toBeVisible();
		expect(matches.mock.calls.map(([, offset]) => offset)).toEqual([0]);
	});

	it('gives nothing to another account', async () => {
		const key = await leave();
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		await back(key);
		await expect.element(rows().nth(4)).toBeVisible();
		expect(matches).toHaveBeenCalledOnce();
	});

	/** The real calls count what they change, so these two only have their request replaced. */
	const answers = (data: unknown): Api => {
		const send = async () => ({ data, response: new Response() });
		return { open: { PUT: send, PATCH: send } } as unknown as Api;
	};
	/** Clubs turned off on Profile visibility: the answer to that save lands now. */
	const saveLands = () =>
		updateMySettings(
			{ privacy: { club: 'private' } },
			{ api: answers({ privacy: {}, picture: null }) }
		);
	/** Joins the club, and waits until the members, which a join changes, are read again. */
	async function join() {
		const real = await vi.importActual<typeof import('../services.js')>('../services.js');
		vi.mocked(joinClub).mockImplementation(async (club) => {
			isMember = true;
			return real.joinClub(club, { api: answers(MINE) });
		});
		const before = members.mock.calls.length;
		await press(/^Join/, 'Join');
		await expect.element(page.getByRole('button', { name: /^Leave/ })).toBeVisible();
		await vi.waitFor(() => expect(members).toHaveBeenCalledTimes(before + 1));
		await expect.element(page.getByText('No members to show.')).toBeVisible();
	}
	/** Leaves the page as it is now, and comes Back to it. */
	async function awayAndBack() {
		const key = entry().capture();
		expect(key).not.toBeNull();
		await cleanup();
		matches.mockClear();
		await back(key);
	}

	it('keeps every row after a join, when no setting changed', async () => {
		await open();
		await more().click();
		await expect.element(rows().nth(6)).toBeVisible();
		await join();
		await awayAndBack();
		await expect.element(rows().nth(6)).toBeVisible();
		expect(matches).not.toHaveBeenCalled();
	});

	it('reads again when a setting was saved after the rows came back, also after a join', async () => {
		await back(await leave());
		await expect.element(rows().nth(6)).toBeVisible();
		await saveLands();
		await join();
		await awayAndBack();
		await expect.element(rows().nth(4)).toBeVisible();
		expect(matches.mock.calls.map(([, offset]) => offset)).toEqual([0]);
	});

	it('reads again when a setting was saved while the first read was out, also after a join', async () => {
		const first = deferred<ClubMatchesPage>();
		matches.mockReturnValueOnce(first.promise);
		await open();
		await expect.element(section().getByText('Loading the matches…')).toBeVisible();
		await saveLands();
		first.resolve({ items: PLAYED.slice(0, 5), count: PLAYED.length });
		await expect.element(rows().nth(4)).toBeVisible();
		await join();
		await awayAndBack();
		await expect.element(rows().nth(4)).toBeVisible();
		expect(matches.mock.calls.map(([, offset]) => offset)).toEqual([0]);
	});

	it('reads again when a setting was saved before Show more, also after a join', async () => {
		await open();
		await expect.element(more()).toBeVisible();
		await saveLands();
		await more().click();
		await expect.element(rows().nth(6)).toBeVisible();
		await join();
		await awayAndBack();
		await expect.element(rows().nth(4)).toBeVisible();
		expect(matches.mock.calls.map(([, offset]) => offset)).toEqual([0]);
	});

	it('keeps the rows of a Try again that was sent after a setting was saved', async () => {
		matches.mockRejectedValueOnce(offline());
		await open();
		await expect.element(alert()).toBeVisible();
		await saveLands();
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(rows().nth(4)).toBeVisible();
		await join();
		await awayAndBack();
		await expect.element(rows().nth(4)).toBeVisible();
		expect(matches).not.toHaveBeenCalled();
	});
});
