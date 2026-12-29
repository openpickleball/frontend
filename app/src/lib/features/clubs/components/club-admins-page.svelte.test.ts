/** `/clubs/[code]/admins` (frontend#518). Made-up clubs, players and addresses only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { toast } from 'svelte-sonner';
import { goto } from '$app/navigation';
import { ReauthCancelled, loadClubs, session } from '#lib/features/auth/index.js';
import { AccountChanged } from '#lib/features/organizer/index.js';
import {
	ADMINS_INTRO,
	adminsLoadFailed,
	CLUB_TWO_FACTOR_TITLE,
	inviteNotAllowed,
	lastAdmin,
	leaveNotAllowed,
	removeNotAllowed,
	tooManyInvites
} from '../copy.js';
import * as services from '../services.js';
import type { ClubAdmin } from '../services.js';
import ClubAdminsPage from './club-admins-page.svelte';
import {
	OSIER,
	TARNWICK,
	conflict,
	deferred,
	mfaRequired,
	notFound,
	offline,
	refusal,
	takenDown,
	throttled
} from './clubs-testing.js';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));
vi.mock('svelte-sonner', () => ({ toast: vi.fn() }));
vi.mock('../services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('../services.js')>()),
	listClubAdmins: vi.fn(),
	inviteClubAdmin: vi.fn(),
	removeClubAdmin: vi.fn(),
	readClubs: vi.fn()
}));
vi.mock('#lib/features/auth/index.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('#lib/features/auth/index.js')>()),
	loadClubs: vi.fn(async () => {})
}));
const list = vi.mocked(services.listClubAdmins);
const invite = vi.mocked(services.inviteClubAdmin);
const remove = vi.mocked(services.removeClubAdmin);
const clubsNow = vi.mocked(services.readClubs);

const NAME = OSIER.name;
const ME: ClubAdmin = { player: 'P-ME00-0001', display_name: 'Isolde Fernhollow', you: true };
const ROWAN: ClubAdmin = { player: 'P-ROWN-0002', display_name: 'Rowan Thackeray', you: false };
const NAMELESS: ClubAdmin = { player: 'P-NONE-0003', display_name: null, you: false };
const NOBODY: ClubAdmin = { player: null, display_name: null, you: false };
const MEMBERSHIP = {
	organizer: 'G-TEST-0001',
	name: 'Test Paddle League',
	role: 'admin' as const,
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const INVITED =
	'If this address can be invited, an email with a link is on its way. The link works once and for 7 days. The person accepts while signed in to OPEN with that address.';

beforeEach(() => {
	vi.clearAllMocks();
	list.mockReset().mockResolvedValue([ME, ROWAN, NAMELESS, NOBODY]);
	invite.mockReset().mockResolvedValue();
	remove.mockReset().mockResolvedValue();
	clubsNow.mockReset();
	session.apply({ status: 'signed_in', email: 'warden@example.com' });
	session.clubs = [OSIER];
	session.organizers = [];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

const open = () => render(ClubAdminsPage, { code: OSIER.club });
type Screen = Awaited<ReturnType<typeof open>>;
const rows = (screen: Screen) => screen.getByTestId('club-admin');
const texts = (screen: Screen) =>
	rows(screen)
		.elements()
		.map((row) => (row as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
const email = (screen: Screen) => screen.getByRole('textbox', { name: 'Email' });
const send = (screen: Screen) => screen.getByRole('button', { name: 'Send invite' });
const dialog = (screen: Screen) => screen.getByRole('alertdialog');
const focusSays = (text: string) =>
	vi.waitFor(() =>
		expect(document.activeElement?.textContent?.replace(/\s+/g, ' ').trim()).toBe(text)
	);
async function ready() {
	const screen = await open();
	await expect.element(rows(screen).first()).toBeVisible();
	return screen;
}
async function inviting(address: string) {
	const screen = await ready();
	await email(screen).fill(address);
	await send(screen).click();
	return screen;
}
/** Opens the confirm of this button and presses its action. */
async function confirmed(name: string) {
	const screen = await ready();
	await screen.getByRole('button', { name, exact: true }).click();
	await expect.element(dialog(screen)).toBeVisible();
	await dialog(screen)
		.getByRole('button', { name: name.split(',')[0], exact: true })
		.click();
	return screen;
}

describe('the list', () => {
	it('has every admin, yourself with Leave, and no way to remove one with no player', async () => {
		const screen = await ready();
		expect(texts(screen)).toEqual([
			'Isolde Fernhollow You P-ME00-0001 Leave',
			'Rowan Thackeray P-ROWN-0002 Remove',
			'No name to show P-NONE-0003 Remove',
			"No player profile This admin has no player profile yet, so you can't remove them here."
		]);
		await expect.element(screen.getByText(ADMINS_INTRO)).toBeVisible();
	});

	it('asks for two-factor and reads nothing when the account has none', async () => {
		session.mfaEnrolled = false;
		const screen = await open();
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
		expect(list).not.toHaveBeenCalled();
		expect(email(screen).elements()).toHaveLength(0);
	});

	it('ends on the two-factor link when the list is refused before two-factor is known', async () => {
		session.mfaEnrolled = null;
		list.mockRejectedValue(mfaRequired());
		const screen = await open();
		await expect.element(screen.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
		expect(list).toHaveBeenCalledOnce();
		expect(rows(screen).elements()).toHaveLength(0);
	});

	it('says that it could not be read, and tries again', async () => {
		list.mockRejectedValueOnce(offline());
		const screen = await open();
		await expect.element(screen.getByText(adminsLoadFailed('network'))).toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(rows(screen).first()).toBeVisible();
	});
});

describe('an invite', () => {
	it('says the same for every address, by keyboard, and clears the field', async () => {
		const screen = await ready();
		await email(screen).click();
		await userEvent.keyboard(' New.Person@Example.com {Enter}');
		await focusSays(INVITED);
		expect(invite).toHaveBeenCalledExactlyOnceWith(OSIER.club, 'new.person@example.com');
		await expect.element(email(screen)).toHaveValue('');
		expect(list).toHaveBeenCalledOnce();
	});

	it.each([
		['', 'Enter an email address.'],
		['not-an-address', /valid email/]
	])('checks the address first: "%s"', async (address, text) => {
		const screen = await inviting(address);
		await expect.element(email(screen)).toHaveAccessibleDescription(text);
		await expect.element(email(screen)).toHaveFocus();
		expect(invite).not.toHaveBeenCalled();
	});

	it.each([
		['the limit of open invites', conflict('open_invites_limit'), tooManyInvites(NAME)],
		['the limit of a day', throttled(), 'Too many requests. Try again in a minute.'],
		['a club taken down', takenDown(), takenDown().message],
		['a 404', notFound(), inviteNotAllowed(NAME)],
		['a lost answer', offline(), "Can't reach OPEN."]
	])('says what stopped it: %s', async (_, error, text) => {
		invite.mockRejectedValue(error);
		const screen = await inviting('new.person@example.com');
		await focusSays(text);
		await expect.element(email(screen)).toHaveValue('new.person@example.com');
	});

	it('puts a refused address on the field', async () => {
		invite.mockRejectedValue(refusal({ status: 422, kind: 'validation' }));
		const screen = await inviting('new.person@example.com');
		await expect.element(email(screen)).toHaveAccessibleDescription('Enter a valid email address.');
	});

	it.each([
		['Cancel of the code prompt', new ReauthCancelled()],
		['another account', new AccountChanged()]
	])('says nothing after %s', async (_, error) => {
		invite.mockRejectedValue(error);
		const screen = await inviting('new.person@example.com');
		await expect.element(send(screen)).toHaveAttribute('aria-disabled', 'false');
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it('sends one at a time', async () => {
		const { promise, resolve } = deferred<void>();
		invite.mockReturnValue(promise);
		const screen = await inviting('new.person@example.com');
		(send(screen).element() as HTMLElement).click();
		resolve();
		await focusSays(INVITED);
		expect(invite).toHaveBeenCalledOnce();
	});
});

describe('a removal', () => {
	it('says what it means, then takes the row away', async () => {
		const screen = await ready();
		await screen.getByRole('button', { name: 'Remove, Rowan Thackeray' }).click();
		await expect
			.element(dialog(screen))
			.toHaveAccessibleName(`Remove Rowan Thackeray from ${NAME}?`);
		await expect
			.element(dialog(screen))
			.toHaveAccessibleDescription(
				`Rowan Thackeray can't manage ${NAME} any more. Invites they sent stop working. They can only come back with a new invite.`
			);
		await dialog(screen).getByRole('button', { name: 'Remove', exact: true }).click();
		await focusSays(`Rowan Thackeray is no longer an admin of ${NAME}.`);
		expect(remove).toHaveBeenCalledExactlyOnceWith(OSIER.club, 'P-ROWN-0002');
		expect(texts(screen)).toHaveLength(3);
		expect(goto).not.toHaveBeenCalled();
	});

	it('counts a 404 as gone when the list says so', async () => {
		remove.mockRejectedValue(notFound());
		list.mockResolvedValueOnce([ME, ROWAN]).mockResolvedValue([ME]);
		const screen = await confirmed('Remove, Rowan Thackeray');
		await expect.element(dialog(screen)).not.toBeInTheDocument();
		expect(texts(screen)).toHaveLength(1);
	});

	it('says that they stay when the list still has them after a 404', async () => {
		remove.mockRejectedValue(notFound());
		const screen = await confirmed('Remove, Rowan Thackeray');
		await expect
			.element(dialog(screen).getByText(removeNotAllowed('Rowan Thackeray', NAME)))
			.toBeVisible();
	});

	it('gives way to the two-factor prompt', async () => {
		remove.mockRejectedValue(mfaRequired());
		const screen = await confirmed('Remove, Rowan Thackeray');
		await expect.element(screen.getByText(CLUB_TWO_FACTOR_TITLE)).toBeVisible();
	});
});

describe('leaving', () => {
	it.each([
		['Home with no other role', [], [OSIER], '/'],
		['Organize with another club', [], [OSIER, TARNWICK], '/organizer'],
		['Organize as an organizer member', [MEMBERSHIP], [OSIER], '/organizer']
	])('goes to %s first, and only then reads the clubs again', async (_, organizers, clubs, to) => {
		session.organizers = organizers;
		session.clubs = clubs;
		const order: string[] = [];
		vi.mocked(goto).mockImplementation(async () => void order.push('goto'));
		vi.mocked(loadClubs).mockImplementation(async () => {
			order.push('read');
			return null;
		});
		await confirmed('Leave, Isolde Fernhollow');
		await vi.waitFor(() => expect(order).toEqual(['goto', 'read']));
		expect(goto).toHaveBeenCalledWith(to, { replaceState: true });
		expect(toast).toHaveBeenCalledWith(`You're no longer an admin of ${NAME}.`);
		expect(remove).toHaveBeenCalledExactlyOnceWith(OSIER.club, 'P-ME00-0001');
	});

	it('says it in the second person', async () => {
		const screen = await ready();
		await screen.getByRole('button', { name: 'Leave, Isolde Fernhollow' }).click();
		await expect.element(dialog(screen)).toHaveAccessibleName(`Stop being an admin of ${NAME}?`);
		await expect
			.element(dialog(screen))
			.toHaveAccessibleDescription(
				`You can't manage ${NAME} any more. Invites you sent stop working. Only another admin can undo this, with a new invite.`
			);
	});

	it('tells the last admin with two-factor what to do', async () => {
		remove.mockRejectedValue(conflict('last_admin'));
		const screen = await confirmed('Leave, Isolde Fernhollow');
		await expect.element(dialog(screen).getByText(lastAdmin(NAME))).toBeVisible();
		expect(goto).not.toHaveBeenCalled();
	});

	it('lets your clubs decide after a 404', async () => {
		remove.mockRejectedValue(notFound());
		clubsNow.mockResolvedValueOnce([OSIER]);
		const screen = await confirmed('Leave, Isolde Fernhollow');
		await expect.element(dialog(screen).getByText(leaveNotAllowed(NAME))).toBeVisible();
		expect(goto).not.toHaveBeenCalled();
		clubsNow.mockResolvedValueOnce([]);
		await dialog(screen).getByRole('button', { name: 'Leave', exact: true }).click();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/', { replaceState: true }));
		// The list is for admins, so it can't say whether you are one.
		expect(list).toHaveBeenCalledOnce();
	});
});
