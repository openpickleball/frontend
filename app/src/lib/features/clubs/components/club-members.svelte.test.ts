/**
 * The Members section of a club's page (frontend#993), and Back to it. SvelteKit's `snapshot` and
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
import { forgetKeptLists, noteOwnChange } from '#lib/features/players/index.js';
import type { ClubMembersPage, clubMembers } from '../services.js';
import ClubPage from './club-page.svelte';
import { deferred, noMatches, noRankings, offline, throttled } from './clubs-testing.js';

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
/** What the page keeps in the history entry, by its id. */
const entry = (id: string): Entry =>
	vi
		.mocked(snapshot)
		.mock.calls.map(([options]) => options as unknown as Entry)
		.findLast((options) => options.id === id)!;
const going = navigating as unknown as { type: string | null };

const CODE = 'C-TEST-0001';
const EVERYONE = [
	{ code: 'P-TEST-0001', display_name: 'Tamsin Vale' },
	...Array.from({ length: 24 }, (_, i) => ({
		code: `P-TEST-1${i}`,
		display_name: `Quill Made-Up ${i + 1}`
	}))
];
const answer = async (
	_: string,
	{ q = '', offset = 0 }: { q?: string; offset?: number } = {}
): Promise<ClubMembersPage> => {
	const found = EVERYONE.filter((m) => m.display_name.toLowerCase().includes(q.toLowerCase()));
	return { items: found.slice(offset, offset + 20), count: found.length };
};
const members = vi.fn<typeof clubMembers>();

beforeEach(() => {
	vi.clearAllMocks();
	members.mockReset().mockImplementation(answer);
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.clubs = [];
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
		members,
		rankings: noRankings,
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
			ownCode: async () => 'P-TEST-0001',
			fetchSettings: async () => null,
			myClubs: async () => []
		}
	});
const section = () => page.getByRole('region', { name: 'Members' });
const rows = () => section().getByRole('listitem');
const box = () => page.getByRole('searchbox', { name: 'Search members by name' });
const more = () => page.getByRole('button', { name: 'Show more' });
const status = () => page.getByTestId('members-status');

it('lists names in the order sent, each a link to the profile, with You on the own row', async () => {
	await open();
	await expect.element(rows().first()).toMatchTextContent(/Tamsin Vale ?, ?You/);
	await expect
		.element(rows().nth(1).getByRole('link'))
		.toHaveAttribute('href', '/players/P-TEST-10');
	expect(rows().elements()).toHaveLength(20);
	expect(section().getByTestId('you-marker').elements()).toHaveLength(1);
	await expect.element(status()).toBeEmptyDOMElement();
});

it('shows more, with focus on the first new row, and then no button', async () => {
	await open();
	await more().click();
	await expect.element(rows().nth(20).getByRole('link')).toHaveFocus();
	expect(rows().elements()).toHaveLength(25);
	expect(more().elements()).toHaveLength(0);
});

it('keeps the rows and the button when more did not load', async () => {
	await open();
	await expect.element(more()).toBeVisible();
	members.mockRejectedValueOnce(offline());
	await more().click();
	await expect
		.element(section().getByRole('alert'))
		.toMatchTextContent("More members didn't load.");
	expect(rows().elements()).toHaveLength(20);
	await more().click();
	await expect.element(rows().nth(24)).toBeVisible();
	expect(section().getByRole('alert').elements()).toHaveLength(0);
});

describe('on its own', () => {
	it('loads and fails without hiding the club, and Try again reads it', async () => {
		const first = deferred<ClubMembersPage>();
		members.mockReturnValueOnce(first.promise);
		await open();
		await expect.element(section().getByText('Loading the members…')).toBeVisible();
		await expect.element(page.getByRole('button', { name: 'Share' })).toBeVisible();
		first.reject(offline());
		await expect
			.element(section().getByRole('alert'))
			.toMatchTextContent("We can't load the members right now. Check your connection");
		await expect.element(page.getByRole('button', { name: 'Share' })).toBeVisible();
		await section().getByRole('button', { name: 'Try again' }).click();
		await expect.element(rows().first()).toBeVisible();
		await expect.element(section()).toHaveFocus();
	});

	it('says that there is nobody to show, with no search box', async () => {
		members.mockResolvedValue({ items: [], count: 0 });
		await open();
		await expect.element(section().getByText('No members to show.')).toBeVisible();
		expect(box().elements()).toHaveLength(0);
	});
});

describe('the search', () => {
	it('narrows the list by name, and says how many match, then nobody', async () => {
		await open();
		await box().fill('tams');
		await expect.element(status()).toHaveTextContent('1 name matches.');
		expect(rows().elements()).toHaveLength(1);
		await box().fill('nobody here');
		await expect.element(status()).toHaveTextContent('No name in this list matches.');
		expect(rows().elements()).toHaveLength(0);
		await expect.element(box()).toHaveValue('nobody here');
		await box().fill('');
		await expect.element(rows().nth(19)).toBeVisible();
		await expect.element(status()).toBeEmptyDOMElement();
	});

	it('keeps the box and its focus when it is cleared after a change', async () => {
		await open();
		await box().fill('nobody here');
		await expect.element(status()).toHaveTextContent('No name in this list matches.');
		await page.getByRole('button', { name: /^Join/ }).click();
		await page.getByRole('alertdialog').getByRole('button', { name: 'Join' }).click();
		await vi.waitFor(() => expect(members).toHaveBeenCalledTimes(3));
		await expect.element(page.getByRole('alertdialog')).not.toBeInTheDocument();
		const whole = deferred<ClubMembersPage>();
		members.mockReturnValueOnce(whole.promise);
		await box().fill('');
		await expect.element(box()).toHaveFocus();
		await expect.element(status()).not.toHaveTextContent('No name in this list matches.');
		whole.reject(offline());
		await expect.element(section().getByRole('alert')).toBeVisible();
		await expect.element(box()).toHaveFocus();
	});

	it('says when to try again after too many', async () => {
		await open();
		await expect.element(rows().first()).toBeVisible();
		members.mockRejectedValueOnce(throttled());
		await box().fill('tams');
		await expect
			.element(section().getByRole('alert'))
			.toMatchTextContent('Too many requests. Try again in a minute.');
		await expect.element(box()).toHaveFocus();
	});
});

describe('Back', () => {
	/** Searches, loads every row and leaves. Gives what the entry keeps. */
	async function leave() {
		await open();
		await box().fill('quill');
		await expect.element(status()).toHaveTextContent('24 names match.');
		await more().click();
		await expect.element(rows().nth(23)).toBeVisible();
		const key = entry('club-members').capture();
		await cleanup();
		members.mockClear();
		return key;
	}
	async function back(key: unknown) {
		going.type = 'popstate';
		await open();
		expect(members).not.toHaveBeenCalled();
		entry('club-members').restore(key);
		going.type = null;
	}

	it('shows the text and every row again with no read, and keeps only a key in the entry', async () => {
		const key = await leave();
		expect(JSON.stringify(key)).not.toMatch(/quill/i);
		await back(key);
		await expect.element(rows().nth(23)).toBeVisible();
		await expect.element(box()).toHaveValue('quill');
		expect(members).not.toHaveBeenCalled();
	});

	it('reads the first page after a change of the own settings or clubs', async () => {
		const key = await leave();
		noteOwnChange();
		await back(key);
		await expect.element(rows().nth(19)).toBeVisible();
		await expect.element(box()).toHaveValue('');
		expect(members.mock.calls.map(([, query]) => query)).toEqual([{}]);
	});

	it('gives nothing to another account', async () => {
		const key = await leave();
		session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
		await back(key);
		await expect.element(rows().nth(19)).toBeVisible();
		await expect.element(box()).toHaveValue('');
	});
});
