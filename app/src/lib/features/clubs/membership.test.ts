/** Join, leave and the home club on a club's page (frontend#993): when a change is sent, and what its
 * answer means. Made-up clubs only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import type { MySettings, Visibility } from '#lib/features/players/index.js';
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
const BIRCH: MyClub = { ...OTHER, club: 'C-TEST-0003', name: 'Birch Yard' };

/** What the made-up backend holds. The reads answer with it, and the calls change it. */
let held: { member: boolean; home: string | null; down: boolean; gone: boolean };
/** The reads after a change fail. */
let readsFail: boolean;
/** The clubs the player is in, or their settings, can't be read. */
let clubsFail: AppError | null;
let settingsFail: boolean;
/** Their own setting for clubs, as the backend has it. */
let visible: Visibility;
/** Whether they appear in rankings. */
let ranking: Visibility;
/** Whether they are in player search. */
let search: Visibility;
/** What was asked and sent, in order. */
let log: string[];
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
	taken_down: held.down,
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
	log = [];
	held = { member: false, home: null, down: false, gone: false };
	[readsFail, same, clubsFail, settingsFail, visible] = [false, true, null, false, 'signed_in'];
	[ranking, search] = ['private', 'signed_in'];
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	account = {
		current: () => same,
		stillSameAccount: vi.fn(async () => {
			log.push('account');
			return same;
		})
	};
	calls.joinClub.mockImplementation(async () => {
		log.push('join');
		held.member = true;
		return mine(false);
	});
	calls.leaveClub.mockImplementation(async () => {
		log.push('leave');
		held.member = false;
		if (held.home === CODE) held.home = null;
	});
	calls.setHomeClub.mockImplementation(async (code) => {
		log.push(`home ${code}`);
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
		fetchSettings: async () => {
			log.push('settings');
			if (settingsFail) throw offline();
			return {
				nameLocked: false,
				privacy: { club: visible, search, ranking }
			} as MySettings;
		},
		myClubs: async () => {
			log.push('clubs');
			if (clubsFail) throw clubsFail;
			// The backend leaves out a club that OPEN took down.
			const own = held.member && !held.down ? [mine(held.home === CODE)] : [];
			return [...[OTHER, BIRCH].filter((one) => one.club === held.home), ...own];
		}
	});
	await view.load(CODE);
	log = [];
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

describe('a club that goes down while a change is out', () => {
	/** A member who is no admin: after this the club is not found for them. */
	async function leaving(answer: () => void) {
		held.member = true;
		const page = await made();
		page.membership.leave();
		calls.leaveClub.mockImplementationOnce(async () => {
			held.gone = true;
			answer();
		});
		await page.membership.confirm();
		return page;
	}

	it('passes on that the player left, because the page is gone', async () => {
		const { view, membership } = await leaving(() => {});
		expect([view.status, membership.open]).toEqual(['not-found', false]);
		expect(gone.mock.calls).toEqual([['You left Osier Lane Club.']]);
	});

	it('passes on that it can not tell, with no advice to reload a page that is gone', async () => {
		await leaving(() => {
			throw offline();
		});
		expect(gone.mock.calls).toEqual([["We can't tell if that worked."]]);
	});

	it('has nothing to say after a refusal', async () => {
		await leaving(() => {
			throw notFound();
		});
		expect(gone.mock.calls).toEqual([['']]);
	});

	it('says nothing for another account', async () => {
		const { view } = await leaving(() => {
			vi.mocked(account.stillSameAccount).mockResolvedValue(false);
		});
		expect([view.status, gone.mock.calls]).toEqual(['ready', []]);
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

/** Another tab or device changed something after this page was read. */
describe('what changed elsewhere since the page was read', () => {
	const LISTED = "Every signed-in player can see your name in the club's list of members.";
	const UNKNOWN =
		"Your settings for clubs, player search and rankings decide whether other players see you in the club's list of members, its rankings and its matches.";
	const ENDS_HOME = "It's your home club, so you'll have no home club.";
	const line = (membership: Membership) => membership.ask?.text.means[0];

	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());
	/** The player had time to read the new question. */
	const read = () => vi.advanceTimersByTimeAsync(1000);

	it('reads only what the question depends on, then checks the account, then sends', async () => {
		const { membership } = await made();
		membership.join();
		await membership.confirm();
		expect(log.slice(0, 3)).toEqual(['settings', 'account', 'join']);
		close(membership);
		log = [];
		await membership.home();
		expect(log.slice(0, 3)).toEqual(['clubs', 'account', `home ${CODE}`]);
		log = [];
		membership.leave();
		await membership.confirm();
		expect(log.slice(0, 3)).toEqual(['clubs', 'account', 'leave']);
	});

	it('Remove never erases another home club, and says which one it is', async () => {
		Object.assign(held, { member: true, home: CODE });
		const { view, membership } = await made();
		held.home = OTHER.club;
		await membership.home();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect([view.isHome, view.homeClub?.name, membership.said]).toEqual([
			false,
			'Alder Court',
			'Alder Court is your home club.'
		]);
		expect(changed).toHaveBeenCalledOnce();
	});

	it('Remove with no home club left says so, and sends nothing', async () => {
		Object.assign(held, { member: true, home: CODE });
		const { membership } = await made();
		held.home = null;
		await membership.home();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect(membership.said).toBe('You have no home club now.');
	});

	it('Set asks before it replaces a home club that the page did not know', async () => {
		held.member = true;
		const { membership } = await made();
		held.home = OTHER.club;
		await membership.home();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect([membership.open, membership.busy, line(membership)]).toEqual([
			true,
			false,
			'It replaces Alder Court. You stay a member of both.'
		]);
		// The second press of a double press.
		await membership.confirm();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		await read();
		await membership.confirm();
		expect(calls.setHomeClub.mock.calls).toEqual([[CODE]]);
	});

	it('Set asks again when the home club is another one than the question named', async () => {
		Object.assign(held, { member: true, home: OTHER.club });
		const { membership } = await made();
		await membership.home();
		held.home = BIRCH.club;
		await membership.confirm();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect([membership.open, line(membership)]).toEqual([
			true,
			'It replaces Birch Yard. You stay a member of both.'
		]);
		await read();
		await membership.confirm();
		expect(calls.setHomeClub.mock.calls).toEqual([[CODE]]);
	});

	it('Set does not join a club again that the player left', async () => {
		held.member = true;
		const { view, membership } = await made();
		held.member = false;
		await membership.home();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect([view.club?.is_member, membership.said]).toEqual([
			false,
			"You're not a member of Osier Lane Club any more."
		]);
		expect(changed).toHaveBeenCalledOnce();
	});

	it('Set sends nothing when the club is the home club already', async () => {
		held.member = true;
		const { view, membership } = await made();
		held.home = CODE;
		await membership.home();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect([view.isHome, membership.said]).toEqual([true, 'Osier Lane Club is your home club.']);
	});

	it('Leave asks again when the club became the home club', async () => {
		held.member = true;
		const { membership } = await made();
		membership.leave();
		expect(membership.ask?.text.means).not.toContain(ENDS_HOME);
		held.home = CODE;
		await membership.confirm();
		expect(calls.leaveClub).not.toHaveBeenCalled();
		expect([membership.open, line(membership)]).toEqual([true, ENDS_HOME]);
		await membership.confirm();
		expect(calls.leaveClub).not.toHaveBeenCalled();
		await read();
		await membership.confirm();
		expect(calls.leaveClub).toHaveBeenCalledOnce();
	});

	it('Join asks again when the player would be listed after all', async () => {
		visible = 'private';
		const { membership } = await made();
		membership.join();
		visible = 'signed_in';
		await membership.confirm();
		expect(calls.joinClub).not.toHaveBeenCalled();
		expect([membership.open, membership.busy, line(membership)]).toEqual([true, false, LISTED]);
		await membership.confirm();
		expect(calls.joinClub).not.toHaveBeenCalled();
		await read();
		await membership.confirm();
		expect(calls.joinClub).toHaveBeenCalledOnce();
	});

	const RANKED = `${LISTED} If you're in OPEN's rankings, they can also see you in the club's rankings, with your rating.`;

	it('Join asks again when the player would be in the rankings after all', async () => {
		const { membership } = await made();
		membership.join();
		expect(line(membership)).toBe(LISTED);
		ranking = 'signed_in';
		await membership.confirm();
		expect(calls.joinClub).not.toHaveBeenCalled();
		expect([membership.open, line(membership), membership.held]).toEqual([true, RANKED, true]);
		await read();
		await membership.confirm();
		expect(calls.joinClub).toHaveBeenCalledOnce();
	});

	it('Join asks again for the list and the rankings together', async () => {
		[visible, ranking] = ['private', 'signed_in'];
		const { membership } = await made();
		membership.join();
		visible = 'signed_in';
		await membership.confirm();
		expect(calls.joinClub).not.toHaveBeenCalled();
		expect(line(membership)).toBe(RANKED);
	});

	const MATCHES =
		"Matches you play at the club can also show here with your name, if every player in them shows their clubs. That's so whether you join or not.";
	const HIDDEN =
		"Your clubs are hidden, so you won't be in the club's list of members or its matches.";

	it.each([
		['in player search', 'signed_in', LISTED],
		[
			'not in player search',
			'private',
			"You're not in player search, so you won't be in the club's list of members."
		]
	] as const)(
		'Join asks again when the clubs were turned on meanwhile, for a player %s',
		async (_, inSearch, first) => {
			[visible, search] = ['private', inSearch];
			const { membership } = await made();
			membership.join();
			expect(line(membership)).toBe(HIDDEN);
			visible = 'signed_in';
			await membership.confirm();
			expect(calls.joinClub).not.toHaveBeenCalled();
			expect([membership.open, membership.held]).toEqual([true, true]);
			expect(membership.ask?.text.means.slice(0, 2)).toEqual([first, MATCHES]);
			await read();
			await membership.confirm();
			expect(calls.joinClub).toHaveBeenCalledOnce();
		}
	);

	it('Join asks nothing more when the player left search, because the matches were named', async () => {
		const { membership } = await made();
		membership.join();
		expect(membership.ask?.text.means).toContain(MATCHES);
		search = 'private';
		await membership.confirm();
		expect(calls.joinClub).toHaveBeenCalledOnce();
	});

	it('Join asks nothing more when the player left rankings, or is in them but not in the list', async () => {
		ranking = 'signed_in';
		const first = await made();
		first.membership.join();
		expect(line(first.membership)).toBe(RANKED);
		ranking = 'private';
		await first.membership.confirm();
		expect(calls.joinClub).toHaveBeenCalledOnce();

		held.member = false;
		visible = 'private';
		const second = await made();
		second.membership.join();
		ranking = 'signed_in';
		await second.membership.confirm();
		expect(calls.joinClub).toHaveBeenCalledTimes(2);
	});

	it('Join asks again when settings that were not known say that the player would be ranked', async () => {
		settingsFail = true;
		const { membership } = await made();
		membership.join();
		expect(line(membership)).toBe(UNKNOWN);
		[settingsFail, ranking] = [false, 'signed_in'];
		await membership.confirm();
		expect(calls.joinClub).not.toHaveBeenCalled();
		expect(line(membership)).toBe(RANKED);
	});

	it('Join asks nothing more when it does less than the player agreed to', async () => {
		const { membership } = await made();
		membership.join();
		visible = 'private';
		await membership.confirm();
		expect(calls.joinClub).toHaveBeenCalledOnce();
	});

	it('Join asks once with the words for not known when the settings can not be read', async () => {
		visible = 'private';
		const { membership } = await made();
		membership.join();
		settingsFail = true;
		await membership.confirm();
		expect(calls.joinClub).not.toHaveBeenCalled();
		expect(line(membership)).toBe(UNKNOWN);
		await read();
		await membership.confirm();
		expect(calls.joinClub).toHaveBeenCalledOnce();
	});

	it('Leave asks once with the words for not known when the clubs can not be read', async () => {
		held.member = true;
		const { membership } = await made();
		membership.leave();
		clubsFail = throttled();
		await membership.confirm();
		expect(calls.leaveClub).not.toHaveBeenCalled();
		expect(line(membership)).toBe("If it's your home club, you'll have no home club.");
		await read();
		await membership.confirm();
		expect(calls.leaveClub).toHaveBeenCalledOnce();
	});

	it.each([
		['no home club', null],
		['this home club', CODE],
		['another home club', OTHER.club]
	])('the home club stays when the clubs can not be read, with %s', async (_, home) => {
		Object.assign(held, { member: true, home });
		const { membership } = await made();
		clubsFail = throttled();
		await membership.home();
		if (membership.open) await membership.confirm();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect(membership.problem || membership.dialogProblem).toBe(
			'Too many requests. Try again in a minute.'
		);
		expect(membership.busy).toBe(false);
	});

	it('says why when the club can not be read again with nothing left to do', async () => {
		held.member = true;
		const { membership } = await made();
		held.home = CODE;
		readsFail = true;
		await membership.home();
		expect(calls.setHomeClub).not.toHaveBeenCalled();
		expect([membership.said, membership.problem]).toEqual([
			'',
			"We can't load this club right now. Check your connection and try again."
		]);
	});

	it('still leaves a club that OPEN took down, and does not promise a way back', async () => {
		Object.assign(held, { member: true, down: true });
		const { membership } = await made();
		membership.leave();
		expect(membership.ask?.text.means).toEqual([
			"If it's your home club, you'll have no home club."
		]);
		await membership.confirm();
		expect(calls.leaveClub).toHaveBeenCalledOnce();
	});

	it('can not tell when the club read again contradicts a clear answer', async () => {
		const { membership } = await made();
		membership.join();
		calls.joinClub.mockResolvedValueOnce(undefined as never);
		await membership.confirm();
		membership.closed();
		expect([membership.said, membership.problem]).toEqual(['', UNSURE]);
	});

	it('shows nothing of a read before the change to another account', async () => {
		visible = 'private';
		const { membership } = await made();
		membership.join();
		const before = membership.ask;
		visible = 'signed_in';
		vi.mocked(account.stillSameAccount).mockResolvedValue(false);
		await membership.confirm();
		expect([membership.ask, calls.joinClub.mock.calls]).toEqual([before, []]);
	});

	it('shows nothing of the read after a change when another account signed in', async () => {
		const { view, membership } = await made();
		membership.join();
		calls.joinClub.mockImplementationOnce(async () => {
			// Another tab signed in: this page doesn't know it yet.
			vi.mocked(account.stillSameAccount).mockResolvedValue(false);
			held.member = true;
			throw offline();
		});
		await membership.confirm();
		expect([view.club?.is_member, view.memberCount]).toEqual([false, 4]);
		membership.closed();
		expect([membership.said, membership.problem, changed.mock.calls]).toEqual(['', '', []]);
	});
});
