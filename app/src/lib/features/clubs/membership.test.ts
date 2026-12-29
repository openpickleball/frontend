/** Join, leave and the home club on a club's page (frontend#993): when a change is sent, and what its
 * answer means. Made-up clubs only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { session } from '#lib/features/auth/index.js';
import type { MySettings } from '#lib/features/players/index.js';
import { ClubView } from './club-view.svelte.js';
import {
	conflict,
	deferred,
	notFound,
	offline,
	refusal,
	throttled
} from './components/clubs-testing.js';
import { CLUB_LIMIT_TEXT, NOT_THROUGH, UNSURE } from './copy.js';
import { Membership, type MembershipCalls } from './membership.svelte.js';
import type { ClubPageData, MyClub } from './services.js';

const CODE = 'C-TEST-0001';
const OTHER: MyClub = {
	club: 'C-TEST-0002',
	name: 'Alder Court',
	city: '',
	region: '',
	picture: null,
	home_club: true
};

/** What the made-up backend holds. The reads answer with it, and the calls change it. */
let held: { member: boolean; home: string | null; clubs: number; gone: boolean };
/** The reads after a change fail. */
let readsFail: boolean;
let account: { current: () => boolean; stillSameAccount: () => Promise<boolean> };
let same: boolean;
const changed = vi.fn();
const gone = vi.fn();

const club = (): ClubPageData => ({
	club: CODE,
	name: 'Osier Lane Club',
	city: '',
	region: '',
	picture: null,
	taken_down: false,
	member_count: held.member ? 5 : 4,
	is_member: held.member
});
const mine = (home: boolean): MyClub => ({
	...OTHER,
	club: CODE,
	name: 'Osier Lane Club',
	home_club: home
});

const calls = {
	joinClub: vi.fn<MembershipCalls['joinClub']>(),
	leaveClub: vi.fn<MembershipCalls['leaveClub']>(),
	setHomeClub: vi.fn<MembershipCalls['setHomeClub']>()
};

beforeEach(() => {
	vi.clearAllMocks();
	held = { member: false, home: null, clubs: 0, gone: false };
	[readsFail, same] = [false, true];
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	account = { current: () => same, stillSameAccount: vi.fn(async () => same) };
	calls.joinClub.mockImplementation(async () => {
		held.member = true;
		return mine(false);
	});
	calls.leaveClub.mockImplementation(async () => {
		held.member = false;
		if (held.home === CODE) held.home = null;
	});
	calls.setHomeClub.mockImplementation(async (code) => {
		held.home = code;
		return code === null ? null : { code, name: 'Osier Lane Club' };
	});
});
afterEach(() => session.reset());

async function made(): Promise<{ view: ClubView; membership: Membership }> {
	const view = new ClubView({
		fetchClub: async () => {
			if (readsFail) throw offline();
			return held.gone ? null : club();
		},
		settledClubs: async () => {},
		ownCode: async () => 'P-MADE-UP',
		fetchSettings: async () =>
			({ nameLocked: false, privacy: { club: 'signed_in', search: 'signed_in' } }) as MySettings,
		myClubs: async () => {
			const own = held.member ? [mine(held.home === CODE)] : [];
			return held.home === OTHER.club ? [OTHER, ...own] : own;
		}
	});
	await view.load(CODE);
	return { view, membership: new Membership(view, account, { changed, gone }, calls) };
}
/** The dialog closes, as its component reports it. */
const close = (membership: Membership) => {
	expect(membership.open).toBe(false);
	membership.closed();
};

it('asks first, then joins with one call, and says so once the dialog is gone', async () => {
	const { view, membership } = await made();
	membership.join();
	expect([membership.open, membership.ask?.kind, calls.joinClub.mock.calls]).toEqual([
		true,
		'join',
		[]
	]);
	const answer = deferred<MyClub>();
	calls.joinClub.mockReturnValueOnce(answer.promise);
	const first = membership.confirm();
	void membership.confirm();
	await vi.waitFor(() => expect(calls.joinClub).toHaveBeenCalled());
	expect([membership.busy, membership.open, view.club?.is_member]).toEqual([true, true, false]);
	held.member = true;
	answer.resolve(mine(false));
	await first;
	expect(calls.joinClub.mock.calls).toEqual([[CODE]]);
	expect([view.club?.is_member, view.memberCount, membership.busy]).toEqual([true, 5, false]);
	expect(membership.said).toBe('');
	close(membership);
	expect(membership.said).toBe('You joined Osier Lane Club.');
	expect(changed).toHaveBeenCalledOnce();
});

it('leaves, and keeps the question as it was while the home club goes', async () => {
	Object.assign(held, { member: true, home: CODE });
	const { view, membership } = await made();
	membership.leave();
	const text = membership.ask?.text;
	expect(text?.means).toContain("It's your home club, so you'll have no home club.");
	await membership.confirm();
	expect(calls.leaveClub.mock.calls).toEqual([[CODE]]);
	expect([view.club?.is_member, view.isHome]).toEqual([false, false]);
	expect(membership.ask?.text).toEqual(text);
	close(membership);
	expect(membership.said).toBe('You left Osier Lane Club.');
});

describe('the home club', () => {
	beforeEach(() => (held.member = true));

	it('is set and removed with one press each, when there is no other one', async () => {
		const { view, membership } = await made();
		await membership.home();
		expect([view.isHome, membership.said, membership.open]).toEqual([
			true,
			'Osier Lane Club is your home club.',
			false
		]);
		await membership.home();
		expect([view.isHome, membership.said]).toEqual([false, 'You have no home club now.']);
		expect(calls.setHomeClub.mock.calls).toEqual([[CODE], [null]]);
	});

	it('is replaced only after a question that names the other one', async () => {
		held.home = OTHER.club;
		const { view, membership } = await made();
		await membership.home();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect(membership.ask?.text).toEqual({
			title: 'Make Osier Lane Club your home club?',
			means: ['It replaces Alder Court. You stay a member of both.']
		});
		await membership.confirm();
		close(membership);
		expect([view.isHome, membership.said]).toEqual([true, 'Osier Lane Club is your home club.']);
	});

	it('says what was wrong on the page, where no dialog is open', async () => {
		calls.setHomeClub.mockRejectedValueOnce(
			refusal({
				kind: 'validation',
				status: 422,
				message: 'Please check the highlighted fields.',
				fields: { home_club: ['You can be in at most 10 clubs. Leave one first.'] }
			})
		);
		const { membership } = await made();
		await membership.home();
		expect([membership.problem, membership.said]).toEqual([
			'You can be in at most 10 clubs. Leave one first.',
			''
		]);
		await membership.home();
		expect(membership.problem).toBe('');
	});
});

describe('who it is for', () => {
	it('sends nothing for another account in another tab', async () => {
		const { membership } = await made();
		membership.join();
		same = false;
		await membership.confirm();
		expect(account.stillSameAccount).toHaveBeenCalledOnce();
		expect(calls.joinClub).not.toHaveBeenCalled();
		expect(changed).not.toHaveBeenCalled();
	});

	it('sends nothing when that can not be checked, and says why', async () => {
		const { membership } = await made();
		membership.join();
		vi.mocked(account.stillSameAccount).mockRejectedValueOnce(offline());
		await membership.confirm();
		expect(calls.joinClub).not.toHaveBeenCalled();
		expect([membership.open, membership.dialogProblem]).toEqual([true, "Can't reach OPEN."]);
	});

	it('does nothing with an answer that lands for another account', async () => {
		const { view, membership } = await made();
		membership.join();
		calls.joinClub.mockImplementationOnce(async () => {
			same = false;
			held.member = true;
			return mine(false);
		});
		await membership.confirm();
		expect([view.club?.is_member, membership.said, changed.mock.calls]).toEqual([false, '', []]);
	});
});

describe('no clear answer', () => {
	it.each([
		['the connection went', offline()],
		['of a fault', refusal()]
	])('reads the club again when %s, and it had worked', async (_, error) => {
		const { membership } = await made();
		membership.join();
		calls.joinClub.mockImplementationOnce(async () => {
			held.member = true;
			throw error;
		});
		await membership.confirm();
		close(membership);
		expect([membership.said, membership.problem]).toEqual(['You joined Osier Lane Club.', '']);
		expect(calls.joinClub).toHaveBeenCalledOnce();
	});

	it('says that it did not go through when the club says so', async () => {
		const { membership } = await made();
		membership.join();
		calls.joinClub.mockRejectedValueOnce(offline());
		await membership.confirm();
		expect([membership.open, membership.dialogProblem]).toEqual([true, NOT_THROUGH]);
	});

	it('says that it can not tell when that read fails too, and guesses nothing', async () => {
		const { view, membership } = await made();
		membership.join();
		calls.joinClub.mockImplementationOnce(async () => {
			readsFail = true;
			throw offline();
		});
		await membership.confirm();
		expect(membership.problem).toBe('');
		close(membership);
		expect([membership.problem, membership.said]).toEqual([UNSURE, '']);
		expect(view.club?.is_member).toBe(false);
	});

	it('can not tell about a home club it could not read', async () => {
		held.member = true;
		const { view, membership } = await made();
		calls.setHomeClub.mockImplementationOnce(async () => {
			readsFail = true;
			throw offline();
		});
		await membership.home();
		expect([membership.problem, view.isHome]).toEqual([UNSURE, false]);
	});
});

it('goes by the answer when only the read after it failed, with no number', async () => {
	const { view, membership } = await made();
	membership.join();
	calls.joinClub.mockImplementationOnce(async () => {
		readsFail = true;
		return mine(false);
	});
	await membership.confirm();
	close(membership);
	expect(membership.said).toBe('You joined Osier Lane Club.');
	expect([view.club?.is_member, view.memberCount]).toEqual([true, null]);
});

describe('a refusal', () => {
	it.each([
		['an 11th club', conflict('club_limit'), CLUB_LIMIT_TEXT],
		['too many requests', throttled(), 'Too many requests. Try again in a minute.'],
		['a 404 with the club still there', notFound(), "You can't join Osier Lane Club right now."]
	])('keeps the dialog open with the reason for %s', async (_, error, text) => {
		const { membership } = await made();
		membership.join();
		calls.joinClub.mockRejectedValueOnce(error);
		await membership.confirm();
		expect([membership.open, membership.busy, membership.dialogProblem]).toEqual([
			true,
			false,
			text
		]);
	});

	it('gives way to the not found page when the club is gone', async () => {
		const { view, membership } = await made();
		membership.join();
		calls.joinClub.mockImplementationOnce(async () => {
			held.gone = true;
			throw notFound();
		});
		await membership.confirm();
		expect([view.status, membership.open]).toEqual(['not-found', false]);
		expect(gone).toHaveBeenCalledOnce();
	});
});

it('leaves a problem of the dialog behind when it is cancelled', async () => {
	const { membership } = await made();
	membership.join();
	calls.joinClub.mockRejectedValueOnce(conflict('club_limit'));
	await membership.confirm();
	membership.open = false;
	close(membership);
	expect([membership.problem, membership.said]).toEqual(['', '']);
	membership.join();
	expect(membership.dialogProblem).toBe('');
});

it('forgets the last message when the next question opens, and says nothing after Cancel', async () => {
	held.member = true;
	const { membership } = await made();
	await membership.home();
	expect(membership.said).not.toBe('');
	membership.leave();
	expect(membership.said).toBe('');
	membership.open = false;
	close(membership);
	expect([membership.said, membership.problem]).toEqual(['', '']);
});
