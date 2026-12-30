/** What a club's page knows (frontend#993): one club, for one account. Made-up clubs only. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import type { MySettings } from '#lib/features/players/index.js';
import { ClubView, type ClubViewDeps } from './club-view.svelte.js';
import { deferred, offline, refusal } from './components/clubs-testing.js';
import type { ClubPageData, MyClub } from './services.js';

const club = (code: string, name: string): ClubPageData => ({
	club: code,
	name,
	city: '',
	region: '',
	picture: null,
	taken_down: false,
	member_count: 0,
	is_member: false
});
const OSIER = club('C-TEST-0001', 'Osier Lane Club');
const ALDER = club('C-TEST-0002', 'Alder Court');

const mine = ({ club, name, city, region }: ClubPageData, home_club = false): MyClub => ({
	club,
	name,
	city,
	region,
	picture: null,
	home_club
});
/** Only what the page looks at: the lock and the two settings of a member list. */
const settings = (club: 'signed_in' | 'private' = 'signed_in') =>
	({ nameLocked: false, privacy: { club, search: 'signed_in' } }) as MySettings;

const made = (deps: Partial<ClubViewDeps> = {}) =>
	new ClubView({
		fetchClub: vi.fn(async () => OSIER),
		settledClubs: vi.fn(async () => {}),
		ownCode: vi.fn(async () => 'P-MADE-UP'),
		fetchSettings: vi.fn(async () => settings()),
		myClubs: vi.fn(async () => []),
		...deps
	});

beforeEach(() => session.apply({ status: 'signed_in', email: 'quill@example.com' }));
afterEach(() => session.reset());

it('asks for everything at once, and shows the club when all of it is here', async () => {
	const clubs = deferred<void>();
	const own = deferred<string | null>();
	const deps = { settledClubs: vi.fn(() => clubs.promise), ownCode: vi.fn(() => own.promise) };
	const view = made(deps);
	const loaded = view.load(OSIER.club);
	expect(deps.settledClubs).toHaveBeenCalledOnce();
	expect(deps.ownCode).toHaveBeenCalledOnce();
	clubs.resolve();
	await Promise.resolve();
	expect([view.status, view.club]).toEqual(['loading', null]);
	own.resolve('P-MADE-UP');
	expect(await loaded).toBe(true);
	expect([view.status, view.club, view.noPlayer]).toEqual(['ready', OSIER, false]);
});

it('knows an account with no player, and never takes a failed read for one', async () => {
	const none = made({ ownCode: async () => null });
	await none.load(OSIER.club);
	expect([none.status, none.noPlayer]).toEqual(['ready', true]);

	const failed = made({
		ownCode: async () => Promise.reject(offline()),
		settledClubs: async () => Promise.reject(offline())
	});
	await failed.load(OSIER.club);
	expect([failed.status, failed.noPlayer]).toEqual(['ready', false]);
});

it('is not found at once, whatever else is out', async () => {
	const view = made({ fetchClub: async () => null, ownCode: () => new Promise(() => {}) });
	expect(await view.load('C-TEST-0009')).toBe(true);
	expect([view.status, view.club]).toEqual(['not-found', null]);
});

it('keeps why it failed, and loads the same club again', async () => {
	const error = refusal();
	const fetchClub = vi.fn<ClubViewDeps['fetchClub']>().mockRejectedValueOnce(error);
	const view = made({ fetchClub });
	await view.load(OSIER.club);
	expect([view.status, view.error]).toEqual(['error', error]);
	fetchClub.mockResolvedValue(OSIER);
	expect(await view.retry()).toBe(true);
	expect(fetchClub.mock.calls).toEqual([[OSIER.club], [OSIER.club]]);
	expect([view.status, view.error, view.club]).toEqual(['ready', null, OSIER]);
});

it('drops an answer for the club before, and after the page went', async () => {
	const first = deferred<ClubPageData | null>();
	const fetchClub = vi
		.fn<ClubViewDeps['fetchClub']>()
		.mockReturnValueOnce(first.promise)
		.mockResolvedValue(ALDER);
	const view = made({ fetchClub });
	const old = view.load(OSIER.club);
	await view.load(ALDER.club);
	first.resolve(OSIER);
	expect(await old).toBe(false);
	expect(view.club).toEqual(ALDER);

	const gone = deferred<ClubPageData | null>();
	fetchClub.mockReturnValue(gone.promise);
	const last = view.load(OSIER.club);
	view.cancel();
	gone.resolve(OSIER);
	expect(await last).toBe(false);
	expect(view.club).toBeNull();
});

it.each([
	['the club', 'fetchClub'],
	['the player', 'ownCode']
] as const)('drops an answer about %s that another account asked for', async (_, late) => {
	const answer = deferred<never>();
	const view = made({ [late]: () => answer.promise });
	const loaded = view.load(OSIER.club);
	session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
	answer.resolve((late === 'fetchClub' ? OSIER : null) as never);
	expect(await loaded).toBe(false);
	expect([view.status, view.club, view.noPlayer]).toEqual(['loading', null, false]);
});

it('knows the settings, the own code and the number of members', async () => {
	const view = made({ fetchClub: async () => ({ ...OSIER, member_count: 12 }) });
	await view.load(OSIER.club);
	expect([view.settings, view.ownCode, view.memberCount]).toEqual([settings(), 'P-MADE-UP', 12]);

	const failed = made({ fetchSettings: async () => Promise.reject(offline()) });
	await failed.load(OSIER.club);
	expect([failed.status, failed.settings]).toEqual(['ready', null]);
});

it('asks for the home club of a member only, and never for a club that is down', async () => {
	const myClubs = vi.fn(async () => [mine(ALDER, true), mine(OSIER)]);
	const other = made({ myClubs });
	await other.load(OSIER.club);
	expect([myClubs.mock.calls.length, other.homeClub]).toEqual([0, undefined]);

	const member = { ...OSIER, is_member: true };
	const view = made({ myClubs, fetchClub: async () => member });
	await view.load(OSIER.club);
	expect([view.homeClub?.club, view.isHome]).toEqual([ALDER.club, false]);

	const home = made({ myClubs: async () => [mine(OSIER, true)], fetchClub: async () => member });
	await home.load(OSIER.club);
	expect(home.isHome).toBe(true);

	const none = made({ myClubs: async () => [mine(OSIER)], fetchClub: async () => member });
	await none.load(OSIER.club);
	expect([none.homeClub, none.isHome]).toEqual([null, false]);

	const unread = made({
		myClubs: async () => Promise.reject(offline()),
		fetchClub: async () => member
	});
	await unread.load(OSIER.club);
	expect([unread.status, unread.homeClub, unread.isHome]).toEqual(['ready', undefined, false]);

	myClubs.mockClear();
	const down = made({ myClubs, fetchClub: async () => ({ ...member, taken_down: true }) });
	await down.load(OSIER.club);
	expect([down.status, myClubs.mock.calls.length]).toEqual(['ready', 0]);
});

it('reads it all again with no loading in between, and asks for fresh settings', async () => {
	const next = deferred<ClubPageData | null>();
	const fetchClub = vi.fn<ClubViewDeps['fetchClub']>().mockResolvedValueOnce(OSIER);
	fetchClub.mockReturnValueOnce(next.promise);
	const fetchSettings = vi.fn<ClubViewDeps['fetchSettings']>().mockResolvedValueOnce(settings());
	fetchSettings.mockResolvedValueOnce(settings('private'));
	const view = made({ fetchClub, fetchSettings, myClubs: async () => [mine(OSIER, true)] });
	await view.load(OSIER.club);
	const again = view.refresh();
	expect([view.status, view.club]).toEqual(['ready', OSIER]);
	next.resolve({ ...OSIER, is_member: true, member_count: 1 });
	expect(await again).toBe('ready');
	expect([view.club?.is_member, view.memberCount, view.isHome]).toEqual([true, 1, true]);
	expect(view.settings?.privacy.club).toBe('private');
	expect(fetchSettings.mock.calls).toEqual([[false], [true]]);
});

it('keeps the page when the second read fails, and goes to not found for a 404', async () => {
	const fetchClub = vi.fn<ClubViewDeps['fetchClub']>().mockResolvedValueOnce(OSIER);
	fetchClub.mockRejectedValueOnce(offline()).mockResolvedValueOnce(null);
	const view = made({ fetchClub });
	await view.load(OSIER.club);
	expect(await view.refresh()).toBe('failed');
	expect([view.status, view.club]).toEqual(['ready', OSIER]);
	expect(await view.refresh()).toBe('not-found');
	expect([view.status, view.club]).toEqual(['not-found', null]);
});

it('drops a second read that a later one, the way out or another account passed', async () => {
	const late = deferred<ClubPageData | null>();
	const fetchClub = vi.fn<ClubViewDeps['fetchClub']>().mockResolvedValueOnce(OSIER);
	fetchClub.mockReturnValueOnce(late.promise).mockResolvedValueOnce(OSIER);
	const view = made({ fetchClub });
	await view.load(OSIER.club);
	const old = view.refresh();
	await view.refresh();
	late.resolve({ ...OSIER, is_member: true });
	expect(await old).toBe('dropped');
	expect(view.club?.is_member).toBe(false);

	const gone = deferred<ClubPageData | null>();
	fetchClub.mockReturnValueOnce(gone.promise);
	const last = view.refresh();
	session.apply({ status: 'signed_in', email: 'someone-else@example.com' });
	gone.resolve({ ...OSIER, is_member: true });
	expect(await last).toBe('dropped');
	expect(view.club?.is_member).toBe(false);
});

it('passes on that OPEN took the club down when a second read says so', async () => {
	const fetchClub = vi.fn<ClubViewDeps['fetchClub']>().mockResolvedValueOnce(OSIER);
	fetchClub.mockResolvedValueOnce({ ...OSIER, taken_down: true });
	session.clubs = [{ club: OSIER.club, name: OSIER.name, city: '', region: '', taken_down: false }];
	const view = made({ fetchClub });
	await view.load(OSIER.club);
	expect(session.clubs[0].taken_down).toBe(false);
	expect(await view.refresh()).toBe('ready');
	expect(session.clubs[0].taken_down).toBe(true);
});

it('takes what a change answered when it could not read the club again', async () => {
	const member = { ...OSIER, is_member: true, member_count: 3 };
	const view = made({ fetchClub: async () => member, myClubs: async () => [mine(OSIER, true)] });
	await view.load(OSIER.club);
	view.takeMembership(false);
	expect([view.club?.is_member, view.memberCount, view.isHome]).toEqual([false, null, false]);
	view.takeMembership(true);
	view.takeHomeClub({ club: ALDER.club, name: ALDER.name });
	expect([view.club?.is_member, view.homeClub?.name]).toEqual([true, 'Alder Court']);
});
