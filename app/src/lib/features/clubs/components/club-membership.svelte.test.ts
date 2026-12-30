/** Join, leave and the home club on a club's page (frontend#993). Made-up clubs only. */
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- the page needs the app styles
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { toast } from 'svelte-sonner';
import * as auth from '#lib/features/auth/index.js';
import type { MySettings, Visibility } from '#lib/features/players/index.js';
import * as services from '../services.js';
import ClubPage from './club-page.svelte';
import { conflict, deferred, noMatches, noRankings, notFound, offline } from './clubs-testing.js';

const { session } = auth;
const account = vi.hoisted(() => ({ still: vi.fn(async () => true) }));
vi.mock('#lib/features/auth/index.js', async (importOriginal) => {
	const real = await importOriginal<typeof import('#lib/features/auth/index.js')>();
	return {
		...real,
		watchSameAccount: () => ({ ...real.watchSameAccount(), stillSameAccount: account.still })
	};
});
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	joinClub: vi.fn(),
	leaveClub: vi.fn(),
	setHomeClub: vi.fn()
}));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), afterNavigate: vi.fn(), snapshot: vi.fn() }));
const joinClub = vi.mocked(services.joinClub);
const leaveClub = vi.mocked(services.leaveClub);
const setHomeClub = vi.mocked(services.setHomeClub);

const CODE = 'C-TEST-0001';
const NAME = 'Osier Lane Club';
const ME = { code: 'P-TEST-0001', display_name: 'Tamsin Vale' };
const BEA = { code: 'P-TEST-0002', display_name: 'Bea Sorrel' };
const OTHER = { club: 'C-TEST-0002', name: 'Alder Court' };

/** What the made-up backend holds. */
let held: {
	member: boolean;
	home: string | null;
	club: Visibility;
	search: Visibility;
	teen: boolean;
	noPlayer: boolean;
	down: boolean;
	gone: boolean;
	fails: boolean;
};
const listed = () => held.member && held.club === 'signed_in' && held.search === 'signed_in';
const members = vi.fn(async () => {
	const items = listed() ? [BEA, ME] : [BEA];
	return { items, count: items.length };
});
const mine = (club: { club: string; name: string }): services.MyClub => ({
	...club,
	city: '',
	region: '',
	picture: null,
	home_club: held.home === club.club
});

beforeEach(() => {
	vi.clearAllMocks();
	account.still.mockResolvedValue(true);
	held = {
		member: false,
		home: null,
		club: 'signed_in',
		search: 'signed_in',
		teen: false,
		noPlayer: false,
		down: false,
		gone: false,
		fails: false
	};
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.clubs = [];
	joinClub.mockImplementation(async () => {
		held.member = true;
		return mine({ club: CODE, name: NAME });
	});
	leaveClub.mockImplementation(async () => {
		held.member = false;
		if (held.home === CODE) held.home = null;
	});
	setHomeClub.mockImplementation(async (code) => {
		held.home = code;
		return code === null ? null : { code, name: NAME };
	});
});
afterEach(async () => {
	await cleanup();
	session.reset();
});

async function open(start: Partial<typeof held> = {}) {
	Object.assign(held, start);
	return render(ClubPage, {
		code: CODE,
		members,
		rankings: noRankings,
		matches: noMatches,
		deps: {
			fetchClub: async () => {
				if (held.fails) throw offline();
				if (held.gone) return null;
				return {
					club: CODE,
					name: NAME,
					city: 'Fenwater',
					region: '',
					picture: null,
					taken_down: held.down,
					member_count: listed() ? 2 : 1,
					is_member: held.member
				};
			},
			settledClubs: async () => {},
			ownCode: async () => (held.noPlayer ? null : ME.code),
			fetchSettings: async () =>
				held.noPlayer
					? null
					: ({
							nameLocked: held.teen,
							privacy: { club: held.club, search: held.search }
						} as MySettings),
			myClubs: async () => [
				...(held.home === OTHER.club ? [mine(OTHER)] : []),
				...(held.member ? [mine({ club: CODE, name: NAME })] : [])
			]
		}
	});
}
type Screen = Awaited<ReturnType<typeof open>>;
const button = (screen: Screen, name: string) => screen.getByRole('button', { name, exact: true });
const join = (screen: Screen) => button(screen, `Join ${NAME}`);
const leave = (screen: Screen) => button(screen, `Leave ${NAME}`);
const setHome = (screen: Screen) => button(screen, `Set as home club (${NAME})`);
const removeHome = (screen: Screen) => button(screen, `Remove as home club (${NAME})`);
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const said = (screen: Screen) => screen.getByTestId('membership-status');
const none = (locator: { elements: () => Element[] }) => expect(locator.elements()).toHaveLength(0);

it('joins after a question, and shows what the backend has then', async () => {
	const screen = await open();
	await expect.element(screen.getByText('1 member', { exact: true })).toBeVisible();
	none(leave(screen));
	none(setHome(screen));
	await join(screen).click();
	await expect.element(dialog(screen)).toMatchTextContent(`Join ${NAME}?`);
	await expect
		.element(dialog(screen))
		.toMatchTextContent(
			"Every signed-in player can see your name in the club's list of members. Matches you play at the club can also show here with your name, if every player in them shows their clubs. That's so whether you join or not. Nobody at the club approves new members."
		);
	await expect
		.element(dialog(screen).getByRole('link', { name: 'Change who sees your clubs' }))
		.toHaveAttribute('href', '/profile/privacy#privacy-club');
	expect(joinClub).not.toHaveBeenCalled();
	await dialog(screen).getByRole('button', { name: 'Join' }).click();
	await expect.element(leave(screen)).toHaveFocus();
	await expect.element(said(screen)).toHaveTextContent(`You joined ${NAME}.`);
	expect(joinClub.mock.calls).toEqual([[CODE]]);
	await expect.element(screen.getByText('2 members', { exact: true })).toBeVisible();
	await expect
		.element(screen.getByRole('region', { name: 'Members' }))
		.toMatchTextContent(/Tamsin Vale ?, ?You/);
	none(join(screen));
});

it('leaves its home club after a question that says so', async () => {
	const screen = await open({ member: true, home: CODE });
	await expect.element(removeHome(screen)).toBeVisible();
	await leave(screen).click();
	await expect
		.element(dialog(screen))
		.toMatchTextContent(
			"It's your home club, so you'll have no home club. You can join again at any time."
		);
	await dialog(screen).getByRole('button', { name: 'Leave' }).click();
	await expect.element(join(screen)).toHaveFocus();
	await expect.element(said(screen)).toHaveTextContent(`You left ${NAME}.`);
	none(removeHome(screen));
	expect(screen.container.innerText).not.toContain('Tamsin Vale');
});

it('gives focus back after Cancel, and sends nothing', async () => {
	const screen = await open();
	await join(screen).click();
	await userEvent.keyboard('{Escape}');
	await expect.element(join(screen)).toHaveFocus();
	expect(joinClub).not.toHaveBeenCalled();
	await expect.element(said(screen)).toBeEmptyDOMElement();
});

describe('the home club', () => {
	it('is set and removed with one press, and focus stays on the button', async () => {
		const screen = await open({ member: true });
		await setHome(screen).click();
		await expect.element(removeHome(screen)).toHaveFocus();
		await expect.element(said(screen)).toHaveTextContent(`${NAME} is your home club.`);
		await removeHome(screen).click();
		await expect.element(setHome(screen)).toHaveFocus();
		await expect.element(said(screen)).toHaveTextContent('You have no home club now.');
		expect(setHomeClub.mock.calls).toEqual([[CODE], [null]]);
	});

	it('replaces another one after a question that names it', async () => {
		const screen = await open({ member: true, home: OTHER.club });
		await setHome(screen).click();
		await expect
			.element(dialog(screen))
			.toMatchTextContent('It replaces Alder Court. You stay a member of both.');
		await dialog(screen).getByRole('button', { name: 'Set as home club' }).click();
		await expect.element(removeHome(screen)).toHaveFocus();
	});

	it('gives focus to the title when the club went down and no button is left', async () => {
		const screen = await open({ member: true });
		await expect.element(setHome(screen)).toBeVisible();
		// In another tab the player left. Then OPEN took the club down.
		Object.assign(held, { member: false, down: true });
		setHomeClub.mockRejectedValue(offline());
		await setHome(screen).click();
		await expect.element(screen.getByTestId('club-taken-down')).toBeVisible();
		none(join(screen));
		none(setHome(screen));
		await expect.element(screen.getByRole('heading', { level: 1, name: NAME })).toHaveFocus();
	});

	it('opens the question when another tab set another home club', async () => {
		const screen = await open({ member: true });
		await expect.element(setHome(screen)).toBeVisible();
		held.home = OTHER.club;
		await setHome(screen).click();
		await expect
			.element(dialog(screen))
			.toMatchTextContent('It replaces Alder Court. You stay a member of both.');
		expect(setHomeClub).not.toHaveBeenCalled();
		await userEvent.keyboard('{Escape}');
		await expect.element(setHome(screen)).toHaveFocus();
	});

	it('sends one change for two quick presses', async () => {
		const answer = deferred<null>();
		setHomeClub.mockReturnValueOnce(answer.promise);
		const screen = await open({ member: true });
		await setHome(screen).click();
		await expect.element(setHome(screen)).toHaveAttribute('aria-disabled', 'true');
		(setHome(screen).element() as HTMLElement).click();
		(leave(screen).element() as HTMLElement).click();
		await vi.waitFor(() => expect(setHomeClub).toHaveBeenCalledOnce());
		none(dialog(screen));
		answer.reject(offline());
		await expect.element(screen.getByText("That didn't go through. Try again.")).toBeVisible();
	});
});

it('says a changed question out loud, and takes no press until it could be read', async () => {
	const screen = await open({ club: 'private' });
	await join(screen).click();
	const text = dialog(screen).getByText(/Your clubs are hidden, so you won't be/);
	await expect.element(text).toBeVisible();
	// Another tab turned the setting on.
	held.club = 'signed_in';
	const send = dialog(screen).getByRole('button', { name: 'Join' });
	await send.click();
	const now = dialog(screen).getByText(/Every signed-in player can see your name/);
	await expect.element(now).toBeVisible();
	expect(now.element().closest('[aria-live="polite"][aria-atomic="true"]')).not.toBeNull();
	await expect.element(send).toHaveFocus();
	(send.element() as HTMLElement).click();
	expect(joinClub).not.toHaveBeenCalled();
	await send.click();
	await expect.element(leave(screen)).toHaveFocus();
	expect(joinClub).toHaveBeenCalledOnce();
});

describe('a member who is not in the list', () => {
	it.each([
		[
			{ club: 'private' as const },
			"You're a member. Your clubs are hidden, so you're not in the club's list of members."
		],
		[
			{ search: 'private' as const },
			"You're a member. You're not in player search, so you're not in the club's list of members."
		]
	])('reads why with %j', async (hidden, text) => {
		const screen = await open({ member: true, ...hidden });
		await expect.element(screen.getByText(text)).toBeVisible();
	});

	it('is told nothing before they join, or while they are listed', async () => {
		const before = await open({ club: 'private' });
		await expect.element(join(before)).toBeVisible();
		expect(before.container.innerText).not.toContain("You're a member");
		await before.unmount();
		const listedNow = await open({ member: true, club: 'signed_in' });
		await expect.element(leave(listedNow)).toBeVisible();
		expect(listedNow.container.innerText).not.toContain("You're a member");
	});
});

it('sends an account with no player to Profile details in place of Join', async () => {
	const screen = await open({ noPlayer: true });
	await expect
		.element(screen.getByRole('link', { name: 'Finish your player profile to join' }))
		.toHaveAttribute('href', '/profile/details');
	none(join(screen));
});

it('offers no Join and no home club for a club that is down, and still Leave', async () => {
	const admin = await open({ down: true });
	await expect.element(admin.getByTestId('club-taken-down')).toBeVisible();
	none(join(admin));
	await admin.unmount();
	const screen = await open({ down: true, member: true });
	await expect.element(leave(screen)).toBeVisible();
	none(setHome(screen));
	await leave(screen).click();
	await expect
		.element(dialog(screen))
		.toMatchTextContent("If it's your home club, you'll have no home club.");
	expect(dialog(screen).element().textContent).not.toContain('You can join again');
	await dialog(screen).getByRole('button', { name: 'Leave' }).click();
	await expect.element(said(screen)).toHaveTextContent(`You left ${NAME}.`);
	await expect.element(screen.getByRole('heading', { level: 1, name: NAME })).toHaveFocus();
});

describe('when it does not work', () => {
	it('keeps the dialog open at the limit of clubs', async () => {
		joinClub.mockRejectedValueOnce(conflict('club_limit'));
		const screen = await open();
		await join(screen).click();
		await dialog(screen).getByRole('button', { name: 'Join' }).click();
		await expect
			.element(dialog(screen).getByRole('alert'))
			.toHaveTextContent(
				"You're in 10 clubs, the most a player can be in. Leave one to join this one."
			);
		await dialog(screen).getByRole('button', { name: 'Cancel' }).click();
		await expect.element(join(screen)).toHaveFocus();
		none(screen.getByRole('alert'));
	});

	it('says on the page that it can not tell', async () => {
		joinClub.mockImplementationOnce(async () => {
			held.fails = true;
			throw offline();
		});
		const screen = await open();
		await join(screen).click();
		await dialog(screen).getByRole('button', { name: 'Join' }).click();
		await expect
			.element(screen.getByRole('alert'))
			.toHaveTextContent("We can't tell if that worked. Reload the page to check.");
		none(dialog(screen));
		await expect.element(join(screen)).toHaveFocus();
	});

	it('gives way to the not found page, with focus on its title', async () => {
		joinClub.mockImplementationOnce(async () => {
			held.gone = true;
			throw notFound();
		});
		const screen = await open();
		await join(screen).click();
		await dialog(screen).getByRole('button', { name: 'Join' }).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: "We couldn't find this page" }))
			.toHaveFocus();
		none(dialog(screen));
	});

	it.each([
		['that they left', () => {}, 'You left Osier Lane Club.'],
		[
			'that it can not tell',
			() => {
				throw offline();
			},
			"We can't tell if that worked."
		]
	])('says %s when the club went down meanwhile', async (_, answer, text) => {
		leaveClub.mockImplementationOnce(async () => {
			held.gone = true;
			answer();
		});
		// A screen reader hears a toast only once the dialog is gone.
		const dialogs = vi.fn();
		vi.mocked(toast).mockImplementation(() => {
			dialogs(document.querySelectorAll('[role="alertdialog"]').length);
			return 1;
		});
		const screen = await open({ member: true });
		await leave(screen).click();
		await dialog(screen).getByRole('button', { name: 'Leave' }).click();
		await vi.waitFor(() => expect(vi.mocked(toast).mock.calls).toEqual([[text]]));
		expect(dialogs).toHaveBeenCalledExactlyOnceWith(0);
		await expect
			.element(screen.getByRole('heading', { level: 1, name: "We couldn't find this page" }))
			.toHaveFocus();
	});

	it('has no message for a refusal on a club that is gone', async () => {
		setHomeClub.mockImplementationOnce(async () => {
			held.gone = true;
			throw notFound();
		});
		const screen = await open({ member: true });
		await setHome(screen).click();
		await expect
			.element(screen.getByRole('heading', { level: 1, name: "We couldn't find this page" }))
			.toHaveFocus();
		expect(toast).not.toHaveBeenCalled();
	});

	it('sends nothing for another account', async () => {
		account.still.mockResolvedValue(false);
		const screen = await open();
		await join(screen).click();
		await dialog(screen).getByRole('button', { name: 'Join' }).click();
		await vi.waitFor(() => expect(account.still).toHaveBeenCalledOnce());
		expect(joinClub).not.toHaveBeenCalled();
	});
});
