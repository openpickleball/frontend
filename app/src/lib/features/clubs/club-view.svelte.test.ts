/** What a club's page knows (frontend#993): one club, for one account. Made-up clubs only. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import { ClubView, type ClubViewDeps } from './club-view.svelte.js';
import { deferred, offline, refusal } from './components/clubs-testing.js';
import type { ClubPageData } from './services.js';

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

const made = (deps: Partial<ClubViewDeps> = {}) =>
	new ClubView({
		fetchClub: vi.fn(async () => OSIER),
		settledClubs: vi.fn(async () => {}),
		ownCode: vi.fn(async () => 'P-MADE-UP'),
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
